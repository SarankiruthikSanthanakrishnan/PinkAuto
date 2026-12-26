import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { AppError } from './appError.js';

const require = createRequire(import.meta.url);
const MODEL_DIR = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
const WASM_DIST_DIR = `${path.join(
  path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm/package.json')),
  'dist'
)}${path.sep}`;

let faceApiPromise = null;

function normalizeGender(value) {
  if (!value || typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  if (lower === 'female' || lower === 'woman' || lower === 'f') return 'female';
  if (lower === 'male' || lower === 'man' || lower === 'm') return 'male';
  return lower;
}

async function loadLocalFaceApi() {
  if (faceApiPromise) {
    return faceApiPromise;
  }

  faceApiPromise = (async () => {
    // Load the Node.js WASM build of @vladmandic/face-api (no native C++ build or external API key needed).
    const wasmBackend = require('@tensorflow/tfjs-backend-wasm');
    if (typeof wasmBackend.setWasmPaths === 'function') {
      wasmBackend.setWasmPaths(WASM_DIST_DIR);
    }

    const faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
    const tf = faceapi.tf;

    await tf.setBackend('wasm');
    await tf.ready();

    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromDisk(MODEL_DIR),
      faceapi.nets.faceLandmark68Net.loadFromDisk(MODEL_DIR),
      faceapi.nets.ageGenderNet.loadFromDisk(MODEL_DIR),
    ]);

    return faceapi;
  })().catch((err) => {
    faceApiPromise = null;
    throw new AppError(
      `Failed to initialize local face detection models: ${err.message}`,
      500,
      'FACE_MODEL_INIT_ERROR'
    );
  });

  return faceApiPromise;
}

function evaluateDetection({
  provider,
  faceDetected,
  multipleFaces,
  detectedGender,
  confidenceScore,
  rawResponse,
}) {
  const approvalThreshold = env.faceAuth.confidenceThreshold;
  const maleRejectThreshold = env.faceAuth.maleRejectThreshold;
  const normalizedGender = normalizeGender(detectedGender);

  if (!faceDetected) {
    return {
      verified: false,
      status: 'rejected',
      provider,
      faceDetected: false,
      multipleFaces: false,
      detectedGender: null,
      confidenceScore: null,
      rejectionReason:
        'No clear face detected in the image. Please upload a clear front-facing photo.',
      rawResponse,
    };
  }

  if (multipleFaces) {
    return {
      verified: false,
      status: 'rejected',
      provider,
      faceDetected: true,
      multipleFaces: true,
      detectedGender: normalizedGender,
      confidenceScore,
      rejectionReason:
        'Multiple faces detected. Only a single person is allowed in the verification photo.',
      rawResponse,
    };
  }

  if (normalizedGender === 'female') {
    if (typeof confidenceScore === 'number' && confidenceScore < approvalThreshold) {
      return {
        verified: false,
        status: 'pending',
        provider,
        faceDetected: true,
        multipleFaces: false,
        detectedGender: 'female',
        confidenceScore,
        rejectionReason: `Confidence (${confidenceScore}%) is below auto-approval threshold (${approvalThreshold}%). Sent for manual admin review.`,
        rawResponse,
      };
    }

    return {
      verified: true,
      status: 'approved',
      provider,
      faceDetected: true,
      multipleFaces: false,
      detectedGender: 'female',
      confidenceScore,
      rejectionReason: null,
      rawResponse,
    };
  }

  if (normalizedGender === 'male') {
    if (typeof confidenceScore === 'number' && confidenceScore < maleRejectThreshold) {
      return {
        verified: false,
        status: 'pending',
        provider,
        faceDetected: true,
        multipleFaces: false,
        detectedGender: 'male',
        confidenceScore,
        rejectionReason: `Low-confidence gender result (male ${confidenceScore}% < ${maleRejectThreshold}% reject threshold). Sent for manual admin review.`,
        rawResponse,
      };
    }

    return {
      verified: false,
      status: 'rejected',
      provider,
      faceDetected: true,
      multipleFaces: false,
      detectedGender: 'male',
      confidenceScore,
      rejectionReason: 'Face authentication failed: only female users are allowed on PinkPath.',
      rawResponse,
    };
  }

  return {
    verified: false,
    status: 'pending',
    provider,
    faceDetected: true,
    multipleFaces: false,
    detectedGender: normalizedGender || 'unknown',
    confidenceScore,
    rejectionReason: 'Gender detection was inconclusive. Sent for manual admin review.',
    rawResponse,
  };
}

function getFemaleProbability(face) {
  if (!face || typeof face.genderProbability !== 'number') return null;
  if (face.gender === 'female') return face.genderProbability;
  if (face.gender === 'male') return 1 - face.genderProbability;
  return null;
}

async function detectAlignedFacesFromSharp(faceapi, tf, pipeline, options) {
  const { data, info } = await pipeline
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const inputTensor = tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], 'int32');
  try {
    return await faceapi
      .detectAllFaces(inputTensor, options)
      .withFaceLandmarks()
      .withAgeAndGender();
  } finally {
    inputTensor.dispose();
  }
}

async function verifyWithLocalNpmModel(filePath) {
  const faceapi = await loadLocalFaceApi();
  const tf = faceapi.tf;

  const options = new faceapi.SsdMobilenetv1Options({
    minConfidence: env.faceAuth.minDetectionScore,
  });

  // Decode JPG/PNG/WEBP with sharp (auto-rotates EXIF & caps width for fast local inference)
  const normalPipeline = sharp(filePath)
    .rotate()
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true });

  const detections = await detectAlignedFacesFromSharp(faceapi, tf, normalPipeline, options);

  if (!Array.isArray(detections) || detections.length === 0) {
    return evaluateDetection({
      provider: 'local',
      faceDetected: false,
      multipleFaces: false,
      detectedGender: null,
      confidenceScore: null,
      rawResponse: { engine: '@vladmandic/face-api', faceCount: 0, landmarksAligned: true },
    });
  }

  if (detections.length > 1) {
    return evaluateDetection({
      provider: 'local',
      faceDetected: true,
      multipleFaces: true,
      detectedGender: null,
      confidenceScore: null,
      rawResponse: {
        engine: '@vladmandic/face-api',
        faceCount: detections.length,
        landmarksAligned: true,
      },
    });
  }

  const face = detections[0];
  const normalFemaleProb = getFemaleProbability(face);

  // Test-time augmentation: evaluate horizontally flipped photo to reduce lighting/pose bias
  let flippedFace = null;
  let flippedFemaleProb = null;
  try {
    const flippedPipeline = sharp(filePath)
      .rotate()
      .flop()
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true });
    const flippedDetections = await detectAlignedFacesFromSharp(
      faceapi,
      tf,
      flippedPipeline,
      options
    );
    if (Array.isArray(flippedDetections) && flippedDetections.length === 1) {
      flippedFace = flippedDetections[0];
      flippedFemaleProb = getFemaleProbability(flippedFace);
    }
  } catch {
    // Non-fatal: fall back cleanly to normal orientation result
  }

  let avgFemaleProb = normalFemaleProb;
  if (typeof normalFemaleProb === 'number' && typeof flippedFemaleProb === 'number') {
    avgFemaleProb = (normalFemaleProb + flippedFemaleProb) / 2;
  }

  let detectedGender = face.gender || null;
  let confidenceScore =
    typeof face.genderProbability === 'number'
      ? Number((face.genderProbability * 100).toFixed(2))
      : null;

  if (typeof avgFemaleProb === 'number') {
    if (avgFemaleProb >= 0.5) {
      detectedGender = 'female';
      confidenceScore = Number((avgFemaleProb * 100).toFixed(2));
    } else {
      detectedGender = 'male';
      confidenceScore = Number(((1 - avgFemaleProb) * 100).toFixed(2));
    }
  }

  return evaluateDetection({
    provider: 'local',
    faceDetected: true,
    multipleFaces: false,
    detectedGender,
    confidenceScore,
    rawResponse: {
      engine: '@vladmandic/face-api',
      landmarksAligned: true,
      faceCount: 1,
      detectionScore: Number((face.detection?.score || 0).toFixed(4)),
      estimatedAge: typeof face.age === 'number' ? Math.round(face.age) : null,
      averagedFemaleProbability:
        typeof avgFemaleProb === 'number' ? Number(avgFemaleProb.toFixed(4)) : null,
      normalPrediction: {
        gender: face.gender || null,
        genderProbability:
          typeof face.genderProbability === 'number'
            ? Number(face.genderProbability.toFixed(4))
            : null,
      },
      flippedPrediction: flippedFace
        ? {
            gender: flippedFace.gender || null,
            genderProbability:
              typeof flippedFace.genderProbability === 'number'
                ? Number(flippedFace.genderProbability.toFixed(4))
                : null,
          }
        : null,
      approvalThreshold: env.faceAuth.confidenceThreshold,
      maleRejectThreshold: env.faceAuth.maleRejectThreshold,
    },
  });
}

function verifyWithDevMock(mockHint = {}) {
  if (env.isProduction) {
    throw new AppError(
      'dev_mock face authentication provider is disabled in production',
      500,
      'INSECURE_FACE_PROVIDER'
    );
  }

  const genderHint = normalizeGender(mockHint.gender);
  const faceCount =
    mockHint.faceCount !== undefined && mockHint.faceCount !== ''
      ? Number(mockHint.faceCount)
      : 1;
  const confidenceRaw =
    mockHint.confidence !== undefined && mockHint.confidence !== ''
      ? Number(mockHint.confidence)
      : 95;

  if (!genderHint) {
    return {
      verified: false,
      status: 'pending',
      provider: 'dev_mock',
      faceDetected: true,
      multipleFaces: false,
      detectedGender: null,
      confidenceScore: null,
      rejectionReason:
        'dev_mock requires x-mock-face-gender header (female/male) or manual admin review.',
      rawResponse: { mode: 'dev_mock', mockHint },
    };
  }

  return evaluateDetection({
    provider: 'dev_mock',
    faceDetected: faceCount > 0,
    multipleFaces: faceCount > 1,
    detectedGender: genderHint,
    confidenceScore: Number.isFinite(confidenceRaw) ? confidenceRaw : null,
    rawResponse: { mode: 'dev_mock', mockHint },
  });
}

/**
 * Verifies an uploaded face photo belongs to a single female user.
 *
 * Supported providers (configured in src/config/config.env via FACE_AUTH_PROVIDER):
 * - "local"    : Runs @vladmandic/face-api + @tensorflow/tfjs + @tensorflow/tfjs-backend-wasm + sharp locally in Node.js (no API key required).
 * - "manual"   : Stores the image locally and queues it as "pending" for admin review.
 * - "dev_mock" : Development-only testing adapter (blocked in production).
 */
export async function verifyFemaleFace(filePath, options = {}) {
  const provider = env.faceAuth.provider;

  if (provider === 'local') {
    return verifyWithLocalNpmModel(filePath);
  }

  if (provider === 'dev_mock') {
    return verifyWithDevMock(options.mockHint);
  }

  return {
    verified: false,
    status: 'pending',
    provider: 'manual',
    faceDetected: true,
    multipleFaces: false,
    detectedGender: null,
    confidenceScore: null,
    rejectionReason: null,
    rawResponse: {
      note: 'Queued for manual admin face verification. Set FACE_AUTH_PROVIDER=local for local npm AI detection.',
    },
  };
}

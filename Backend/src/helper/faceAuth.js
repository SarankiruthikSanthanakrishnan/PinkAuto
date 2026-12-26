import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from './appError.js';

function normalizeGender(value) {
  if (!value || typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  if (lower === 'female' || lower === 'woman' || lower === 'f') return 'female';
  if (lower === 'male' || lower === 'man' || lower === 'm') return 'male';
  return lower;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function evaluateDetection({
  provider,
  faceDetected,
  multipleFaces,
  detectedGender,
  confidenceScore,
  rawResponse,
}) {
  const threshold = env.faceAuth.confidenceThreshold;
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
      rejectionReason: 'No clear face detected in the image. Please upload a clear front-facing photo.',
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
      rejectionReason: 'Multiple faces detected. Only a single person is allowed in the verification photo.',
      rawResponse,
    };
  }

  if (normalizedGender !== 'female') {
    return {
      verified: false,
      status: 'rejected',
      provider,
      faceDetected: true,
      multipleFaces: false,
      detectedGender: normalizedGender || 'unknown',
      confidenceScore,
      rejectionReason: 'Face authentication failed: only female users are allowed on PinkPath.',
      rawResponse,
    };
  }

  if (typeof confidenceScore === 'number' && confidenceScore < threshold) {
    return {
      verified: false,
      status: 'pending',
      provider,
      faceDetected: true,
      multipleFaces: false,
      detectedGender: 'female',
      confidenceScore,
      rejectionReason: `Confidence (${confidenceScore}%) is below threshold (${threshold}%). Sent for manual admin review.`,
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

async function verifyWithFacePP(filePath) {
  if (!env.faceAuth.faceppApiKey || !env.faceAuth.faceppApiSecret) {
    throw new AppError(
      'Face++ provider is selected but FACEPP_API_KEY / FACEPP_API_SECRET are missing in config.env',
      503,
      'FACE_PROVIDER_NOT_CONFIGURED'
    );
  }

  const fileBuffer = await fs.readFile(filePath);
  const blob = new Blob([fileBuffer], { type: getMimeType(filePath) });

  const formData = new FormData();
  formData.append('api_key', env.faceAuth.faceppApiKey);
  formData.append('api_secret', env.faceAuth.faceppApiSecret);
  formData.append('image_file', blob, path.basename(filePath));
  formData.append('return_attributes', 'gender,age,blur,headpose');

  const response = await fetch(env.faceAuth.faceppApiUrl, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new AppError(
      `Face++ verification request failed (${response.status}): ${errText}`,
      502,
      'FACE_PROVIDER_ERROR'
    );
  }

  const data = await response.json();
  const faces = Array.isArray(data?.faces) ? data.faces : [];

  if (faces.length === 0) {
    return evaluateDetection({
      provider: 'facepp',
      faceDetected: false,
      multipleFaces: false,
      detectedGender: null,
      confidenceScore: null,
      rawResponse: { faceCount: 0, requestId: data?.request_id },
    });
  }

  if (faces.length > 1) {
    return evaluateDetection({
      provider: 'facepp',
      faceDetected: true,
      multipleFaces: true,
      detectedGender: null,
      confidenceScore: null,
      rawResponse: { faceCount: faces.length, requestId: data?.request_id },
    });
  }

  const genderAttr = faces[0]?.attributes?.gender?.value || null;
  const confidenceRaw = faces[0]?.attributes?.gender?.confidence;
  const confidenceScore =
    typeof confidenceRaw === 'number' ? Number(confidenceRaw.toFixed(2)) : 80;

  return evaluateDetection({
    provider: 'facepp',
    faceDetected: true,
    multipleFaces: false,
    detectedGender: genderAttr,
    confidenceScore,
    rawResponse: {
      faceCount: 1,
      requestId: data?.request_id,
      attributes: faces[0]?.attributes,
    },
  });
}

async function verifyWithHttpService(filePath) {
  if (!env.faceAuth.serviceUrl) {
    throw new AppError(
      'HTTP face auth provider is selected but FACE_AUTH_SERVICE_URL is missing in config.env',
      503,
      'FACE_PROVIDER_NOT_CONFIGURED'
    );
  }

  const fileBuffer = await fs.readFile(filePath);
  const blob = new Blob([fileBuffer], { type: getMimeType(filePath) });

  const formData = new FormData();
  formData.append('image', blob, path.basename(filePath));

  const response = await fetch(env.faceAuth.serviceUrl, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new AppError(
      `Face auth microservice failed (${response.status}): ${errText}`,
      502,
      'FACE_PROVIDER_ERROR'
    );
  }

  const data = await response.json();

  // Expected microservice JSON contract:
  // { faceDetected: boolean, faceCount?: number, multipleFaces?: boolean,
  //   gender: "female" | "male" | string, confidence?: number (0-100) }
  const faceCount = typeof data.faceCount === 'number' ? data.faceCount : data.faceDetected ? 1 : 0;
  const confidenceRaw =
    typeof data.confidence === 'number'
      ? data.confidence <= 1
        ? data.confidence * 100
        : data.confidence
      : null;

  return evaluateDetection({
    provider: 'http',
    faceDetected: Boolean(data.faceDetected ?? faceCount > 0),
    multipleFaces: Boolean(data.multipleFaces ?? faceCount > 1),
    detectedGender: data.gender ?? data.detectedGender ?? null,
    confidenceScore: confidenceRaw !== null ? Number(confidenceRaw.toFixed(2)) : null,
    rawResponse: data,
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
      : genderHint === 'female'
      ? 95
      : 0;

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
 * - "manual"   : Stores the image locally and queues it as "pending" for admin approval.
 * - "facepp"   : Calls Face++ Detect API to verify single face + female gender.
 * - "http"     : Calls your own DeepFace/InsightFace REST endpoint.
 * - "dev_mock" : Development-only testing adapter (blocked in production).
 */
export async function verifyFemaleFace(filePath, options = {}) {
  const provider = env.faceAuth.provider;

  if (provider === 'facepp') {
    return verifyWithFacePP(filePath);
  }

  if (provider === 'http') {
    return verifyWithHttpService(filePath);
  }

  if (provider === 'dev_mock') {
    return verifyWithDevMock(options.mockHint);
  }

  // Safe default: manual verification — never falsely marks an unverified photo as female.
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
      note: 'Queued for manual admin face verification. Set FACE_AUTH_PROVIDER=facepp or http for automated AI verification.',
    },
  };
}

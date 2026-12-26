export function getDbErrorCode(err) {
  return err?.code || err?.cause?.code || null;
}

export function getDbErrorMessage(err) {
  return err?.sqlMessage || err?.cause?.sqlMessage || err?.message || 'Database error';
}

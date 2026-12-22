// Pesan galat yang aman ditampilkan. Kalimat yang ditulis FTM sendiri diteruskan;
// yang datang dari database, jaringan, atau kesalahan program diganti, karena bisa
// memuat nama tabel atau alamat server dan tidak menolong siapa pun.

// Untuk galat yang sudah dibungkus ulang, sehingga kodenya hilang.
const INTERNAL_SERVICE_ERROR_PATTERNS = [
  /\bER_[A-Z0-9_]+\b/i,
  /mysql/i,
  /sql/i,
  /unknown column/i,
  /field list/i,
  /duplicate entry/i,
  /constraint/i,
  /database/i,
  /\b(EAUTH|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ENOTFOUND|ESOCKET|ETIMEDOUT)\b/i,
  /authentication failed/i,
  /getaddrinfo/i,
  /invalid login/i,
  /self[- ]signed certificate/i,
  /certificate/i,
  /ECONN/i,
  /ETIMEDOUT/i,
] as const;

const PROGRAM_ERRORS = [
  AggregateError,
  RangeError,
  ReferenceError,
  SyntaxError,
  TypeError,
];

// Galat MySQL, jaringan, dan Node.js selalu membawa kode, misalnya
// ER_NO_SUCH_TABLE atau ECONNREFUSED. Galat buatan FTM tidak pernah.
function hasErrorCode(error: Error): boolean {
  return typeof (error as { code?: unknown }).code === "string";
}

function isInternalServiceError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    hasErrorCode(error) ||
    INTERNAL_SERVICE_ERROR_PATTERNS.some((pattern) =>
      pattern.test(error.message),
    )
  );
}

function isWrittenForPeople(error: unknown): error is Error {
  return (
    error instanceof Error &&
    !PROGRAM_ERRORS.some((kind) => error instanceof kind)
  );
}

export function getSafeErrorMessage(
  error: unknown,
  {
    fallbackMessage,
    internalMessage,
  }: {
    fallbackMessage: string;
    internalMessage: string;
  },
): string {
  if (isInternalServiceError(error)) {
    return internalMessage;
  }

  return isWrittenForPeople(error) ? error.message : fallbackMessage;
}

export function getSafeErrorStatus(
  error: unknown,
  {
    defaultStatus = 400,
    internalStatus = 500,
  }: {
    defaultStatus?: number;
    internalStatus?: number;
  } = {},
): number {
  return isInternalServiceError(error) ? internalStatus : defaultStatus;
}

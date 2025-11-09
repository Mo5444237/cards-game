export interface JwtPayload {
  sub: string; // User ID
  email?: string;
  role?: string;
  type?: 'access' | 'internal'; // Token type
  iat?: number; // Issued at
  exp?: number; // Expiration
}

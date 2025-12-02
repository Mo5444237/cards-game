export interface JwtPayload {
  sub: string;
  email?: string;
  role?: string;
  type?: 'access' | 'internal';
  iat?: number;
  exp?: number;
}

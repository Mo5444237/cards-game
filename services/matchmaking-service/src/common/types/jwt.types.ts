export interface JwtPayload {
  sub: string; // Subject (User ID)
  email?: string; // User email
  username?: string; // Username
  iat: number; // Issued at (timestamp)
  exp: number; // Expiration time (timestamp)
  iss: string; // Issuer (auth-service)
  aud: string; // Audience (matchmaking-service or general)
}

export interface RequestWithUser extends Request {
  user: JwtPayload;
}

export interface InternalJwtPayload {
  sub: string; // Service name
  service: string; // Service identifier
  iat: number;
  exp: number;
  iss: string;
}

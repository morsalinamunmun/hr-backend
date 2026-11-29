// import jwt, { JwtPayload, SignOptions } from "jsonwebtoken"

// export const generateToken = (payload: JwtPayload, secret: string, expiresIn: string) => {
//     const token = jwt.sign(payload, secret, {
//     expiresIn: expiresIn.trim()   
// } as SignOptions);

//     return token
// }

// export const verifyToken = (token: string, secret: string) => {

//     const verifiedToken = jwt.verify(token, secret);

//     return verifiedToken
// }

import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";

const NEVER_EXPIRES_VALUES = new Set(["never", "none", "infinite", "infinity", "0"]);

export const generateToken = (
  payload: JwtPayload,
  secret: string,
  expiresIn?: string | number
) => {
  const normalized =
    typeof expiresIn === "string" ? expiresIn.trim().toLowerCase() : expiresIn;

  // Empty or explicit "never" creates a persistent token without an exp claim
  if (!normalized || NEVER_EXPIRES_VALUES.has(String(normalized))) {
    return jwt.sign(payload, secret);
  }

  return jwt.sign(payload, secret, {
    expiresIn: expiresIn as SignOptions["expiresIn"],
  });
};

export const verifyToken = (token: string, secret: string) => {
  return jwt.verify(token, secret);
};

export const verifyTokenIgnoreExpiration = (token: string, secret: string) => {
  return jwt.verify(token, secret, { ignoreExpiration: true });
};
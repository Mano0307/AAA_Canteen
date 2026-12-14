import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { HttpError } from '../domain/errors.js';
import { pool } from '../db/client.js';
export interface SessionUser { id:string; collegeId:string|null; roles:string[]; email:string; jti?:string }
declare global { namespace Express { interface Request { user?: SessionUser } } }
const secret=process.env.JWT_SECRET;
if(process.env.NODE_ENV==='production' && (!secret || secret.length<32)) throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
const jwtSecret=secret || 'development-only-secret-replace-before-deploy-0123456789';
export function issueToken(user:SessionUser):string{const jti=user.jti||randomUUID();return jwt.sign({id:user.id,collegeId:user.collegeId,roles:user.roles,email:user.email,jti},jwtSecret,{expiresIn:'12h',issuer:'aaacanteen'});}
export async function validateSession(req:Request):Promise<SessionUser> { const payload=req.user;if(!payload?.jti)throw new HttpError(401,'Your session is invalid or expired.');const result=await pool.query(` SELECT u.id,u.college_id,u.email,u.approved,u.is_active, COALESCE(array_agg(r.name) FILTER (WHERE r.name IS NOT NULL),'{}') roles, s.revoked_at,s.expires_at FROM auth_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id WHERE s.jti=$1 AND s.user_id=$2 GROUP BY u.id,s.revoked_at,s.expires_at `,[payload.jti,payload.id]);const row=result.rows[0];if(!row||row.revoked_at||new Date(row.expires_at).getTime()<=Date.now()){throw new HttpError(401,'Your session is invalid or expired.');}if(!row.is_active)throw new HttpError(403,'This account has been deactivated.');if(!row.approved)throw new HttpError(403,'Your account is awaiting administrator approval.');return{ id:row.id, collegeId:row.college_id, roles: normalizeRoles(row.roles), email:row.email, jti:payload.jti }; }
export function optionalAuth(req:Request,_res:Response,next:NextFunction):void { const value=req.headers.authorization;if(!value){next();return;}if(!value.startsWith('Bearer ')){next(new HttpError(401,'Your session is invalid or expired.'));return;}try{req.user=jwt.verify(value.slice(7),jwtSecret,{issuer:'aaacanteen'}) as SessionUser;}catch{next(new HttpError(401,'Your session is invalid or expired.'));return;}void validateSession(req).then(user=>{req.user=user;next();}).catch(next); }
export function requireAuth(req:Request,_res:Response,next:NextFunction):void { const value=req.headers.authorization; if(!value?.startsWith('Bearer ')){next(new HttpError(401,'Sign in to continue.'));return;} try{req.user=jwt.verify(value.slice(7),jwtSecret,{issuer:'aaacanteen'}) as SessionUser;}catch{next(new HttpError(401,'Your session is invalid or expired.'));return;}void validateSession(req).then(user=>{req.user=user;next();}).catch(next); }
export function allowRoles(...roles:string[]){return(req:Request,_res:Response,next:NextFunction)=>{if(!req.user){next(new HttpError(401,'Sign in to continue.'));return;} if(!req.user.roles.some(role=>roles.includes(role))){next(new HttpError(403,'You do not have permission to perform this action.'));return;}next();};}
export function assertCollegeAccess(user:SessionUser, collegeId:string):void { if(!user.roles.includes('SUPER_ADMIN')&&user.collegeId!==collegeId) throw new HttpError(403,'You cannot access data from another college.'); }
export function normalizeRoles(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String);
	if (typeof value === 'string') return value.replace(/^\{?|\}?$/g, '').split(',').map(role => role.trim()).filter(Boolean);
	return [];
}

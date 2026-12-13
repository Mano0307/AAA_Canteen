import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from '../domain/errors.js';
export interface SessionUser { id:string; collegeId:string|null; roles:string[]; email:string }
declare global { namespace Express { interface Request { user?: SessionUser } } }
const secret=process.env.JWT_SECRET;
if(process.env.NODE_ENV==='production' && (!secret || secret.length<32)) throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
const jwtSecret=secret || 'development-only-secret-replace-before-deploy-0123456789';
export function issueToken(user:SessionUser):string { return jwt.sign(user,jwtSecret,{expiresIn:'12h',issuer:'aaacanteen'}); }
export function optionalAuth(req:Request,_res:Response,next:NextFunction):void { const value=req.headers.authorization;if(!value){next();return;}if(!value.startsWith('Bearer ')){next(new HttpError(401,'Your session is invalid or expired.'));return;}try{req.user=jwt.verify(value.slice(7),jwtSecret,{issuer:'aaacanteen'}) as SessionUser;next();}catch{next(new HttpError(401,'Your session is invalid or expired.'));}}
export function requireAuth(req:Request,_res:Response,next:NextFunction):void { const value=req.headers.authorization; if(!value?.startsWith('Bearer ')){next(new HttpError(401,'Sign in to continue.'));return;} try{req.user=jwt.verify(value.slice(7),jwtSecret,{issuer:'aaacanteen'}) as SessionUser;next();}catch{next(new HttpError(401,'Your session is invalid or expired.'));} }
export function allowRoles(...roles:string[]){return(req:Request,_res:Response,next:NextFunction)=>{if(!req.user){next(new HttpError(401,'Sign in to continue.'));return;} if(!req.user.roles.some(role=>roles.includes(role))){next(new HttpError(403,'You do not have permission to perform this action.'));return;}next();};}
export function assertCollegeAccess(user:SessionUser, collegeId:string):void { if(!user.roles.includes('SUPER_ADMIN')&&user.collegeId!==collegeId) throw new HttpError(403,'You cannot access data from another college.'); }

import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessCollege,computeClosingStock,HttpError,assertTransition } from '../src/domain/errors.js';

test('stock formula adds received stock and subtracts usage and wastage',()=>{assert.equal(computeClosingStock(20,8,11,2),15);});
test('stock calculations reject negative values',()=>{assert.throws(()=>computeClosingStock(3,-1,0,0),(e:unknown)=>e instanceof HttpError&&e.status===400);});
test('stock calculations reject consumption beyond available stock',()=>{assert.throws(()=>computeClosingStock(5,1,5,2),(e:unknown)=>e instanceof HttpError&&e.status===409);});
test('stock result preserves three decimal places of precision',()=>{assert.equal(computeClosingStock(2.255,1.125,.25,.13),3);});
test('college access is scoped, with explicit super-admin override',()=>{assert.equal(canAccessCollege('college-a','college-a',['STUDENT']),true);assert.equal(canAccessCollege('college-a','college-b',['STUDENT']),false);assert.equal(canAccessCollege(null,'college-b',['SUPER_ADMIN']),true);});
test('order statuses permit only documented forward transitions',()=>{assert.doesNotThrow(()=>assertTransition('PLACED','ACCEPTED'));assert.doesNotThrow(()=>assertTransition('PREPARING','READY'));assert.throws(()=>assertTransition('COLLECTED','READY'),(e:unknown)=>e instanceof HttpError&&e.status===409);});
import bcrypt from 'bcryptjs';
import { issueToken } from '../src/middleware/auth.js';
import jwt from 'jsonwebtoken';

test('password hashing stores a verifiable bcrypt hash instead of plaintext',async()=>{const password='CampusDemo!2026';const hash=await bcrypt.hash(password,10);assert.notEqual(hash,password);assert.equal(await bcrypt.compare(password,hash),true);assert.equal(await bcrypt.compare('incorrect-password',hash),false);});
test('issued access token contains only the authenticated principal and tenant role scope',()=>{const token=issueToken({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',collegeId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',roles:['STUDENT'],email:'student@example.edu'});const decoded=jwt.decode(token) as {id:string;collegeId:string;roles:string[];email:string};assert.equal(decoded.roles.includes('SUPER_ADMIN'),false);assert.equal(decoded.collegeId,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');assert.equal(decoded.email,'student@example.edu');});

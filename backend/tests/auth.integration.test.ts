import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function workspaceDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
    try {
      const line = readFileSync(candidate, 'utf8').split(/\r?\n/).find(item => item.startsWith('DATABASE_URL='));
      if (line) return line.slice('DATABASE_URL='.length).trim();
    } catch {}
  }
  return undefined;
}

const databaseUrl = workspaceDatabaseUrl();

test('Team 2 authentication and registration integration', { timeout: 60_000, skip: !databaseUrl }, async () => {
  assert.ok(databaseUrl);
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const collegeA = randomUUID();
  const collegeB = randomUUID();
  const port = 4017;
  let server: ChildProcess | undefined;
  let serverStderr = '';

  try {
    await pool.query(`INSERT INTO colleges(id,name,slug,is_active) VALUES($1,$2,$3,true),($4,$5,$6,true)`, [collegeA, 'Auth Test College A', `auth-a-${collegeA}`, collegeB, 'Auth Test College B', `auth-b-${collegeB}`]);

    server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      cwd: process.cwd(),
      env: { ...process.env, PORT: String(port), JWT_SECRET: 'integration-test-secret-at-least-32-characters', DATABASE_URL: databaseUrl },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    server?.stderr?.on('data', chunk => { serverStderr += chunk.toString(); });

    let ready = false;
    for (let i = 0; i < 80; i++) {
      try {
        const health = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (health.ok) {
          const healthData = await health.json();
          if (healthData.service === 'aaacanteen-api') { ready = true; break; }
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    assert.equal(ready, true, 'API server should start');

    const post = async (path: string, body: unknown, token?: string) => {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      let data: any;
      try { data = JSON.parse(text); } catch { throw new Error(`Non-JSON response for ${path}: status=${response.status} body=${text.slice(0,200)}`); }
      return { status: response.status, data };
    };

    const studentEmail = `student-${randomUUID()}@college.edu`;
    const student = await post('/api/auth/register', {
      name: 'Team Two Student', email: studentEmail, phone: '9876543210', password: 'StudentPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'STUDENT', registerNumber: `REG-${randomUUID()}`, year: 2, section: 'A',
    });
    assert.equal(student.status, 201);
    assert.equal(student.data.user.role, 'STUDENT');
    assert.ok(!('password_hash' in student.data.user));

    const duplicateEmail = await post('/api/auth/register', {
      name: 'Duplicate Email', email: studentEmail, phone: '9876543210', password: 'StudentPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'STUDENT', registerNumber: `REG-${randomUUID()}`, year: 2, section: 'A',
    });
    assert.equal(duplicateEmail.status, 409);

    const duplicateRegNumber = `REG-${randomUUID()}`;
    await post('/api/auth/register', {
      name: 'Register One', email: `reg1-${randomUUID()}@college.edu`, phone: '9876543210', password: 'StudentPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'STUDENT', registerNumber: duplicateRegNumber, year: 2, section: 'A',
    });
    const duplicateRegister = await post('/api/auth/register', {
      name: 'Register Two', email: `reg2-${randomUUID()}@college.edu`, phone: '9876543210', password: 'StudentPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'STUDENT', registerNumber: duplicateRegNumber, year: 2, section: 'B',
    });
    assert.equal(duplicateRegister.status, 409);

    const wrongLogin = await post('/api/auth/login', { email: studentEmail, password: 'WrongPassword!123' });
    assert.equal(wrongLogin.status, 401);

    const login = await post('/api/auth/login', { email: studentEmail, password: 'StudentPass!123' });
    assert.equal(login.status, 200);
    const studentToken = login.data.token;

    const me = await fetch(`http://127.0.0.1:${port}/api/auth/me`, { headers: { authorization: `Bearer ${studentToken}` } });
    assert.equal(me.status, 200);

    const noToken = await fetch(`http://127.0.0.1:${port}/api/auth/me`);
    assert.equal(noToken.status, 401);

    const crossCollege = await fetch(`http://127.0.0.1:${port}/api/reports/summary?collegeId=${collegeB}`, { headers: { authorization: `Bearer ${studentToken}` } });
    const crossCollegeText = await crossCollege.text();
    if (crossCollege.status !== 403) throw new Error(`Cross-college status=${crossCollege.status} body=${crossCollegeText} stderr=${serverStderr}`);

    const logout = await post('/api/auth/logout', {}, studentToken);
    assert.equal(logout.status, 200);
    const reused = await fetch(`http://127.0.0.1:${port}/api/auth/me`, { headers: { authorization: `Bearer ${studentToken}` } });
    assert.equal(reused.status, 401);

    const facultyEmail = `faculty-${randomUUID()}@college.edu`;
    const faculty = await post('/api/auth/register', {
      name: 'Team Two Faculty', email: facultyEmail, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'FACULTY', employeeId: `EMP-${randomUUID()}`, designation: 'Assistant Professor',
    });
    assert.equal(faculty.status, 201);
    assert.equal(faculty.data.user.approved, false);
    assert.equal(faculty.data.user.role, 'FACULTY');

    const pendingLogin = await post('/api/auth/login', { email: facultyEmail, password: 'FacultyPass!123' });
    assert.equal(pendingLogin.status, 403);

    await pool.query('UPDATE users SET approved=true,updated_at=now() WHERE email=$1', [facultyEmail]);
    const facultyLogin = await post('/api/auth/login', { email: facultyEmail, password: 'FacultyPass!123' });
    assert.equal(facultyLogin.status, 200);

    const employeeId = `EMP-${randomUUID()}`;
    await post('/api/auth/register', {
      name: 'Employee One', email: `emp1-${randomUUID()}@college.edu`, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, department: 'Science', role: 'TEACHER', employeeId, designation: 'Lecturer',
    });
    const duplicateEmployee = await post('/api/auth/register', {
      name: 'Employee Two', email: `emp2-${randomUUID()}@college.edu`, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, department: 'Science', role: 'TEACHER', employeeId, designation: 'Lecturer',
    });
    assert.equal(duplicateEmployee.status, 409);

    const studentLogin2 = await post('/api/auth/login', { email: studentEmail, password: 'StudentPass!123' });
    assert.equal(studentLogin2.status, 200);
    const studentToken2 = studentLogin2.data.token;
    const changed = await post('/api/auth/change-password', { currentPassword: 'StudentPass!123', newPassword: 'ChangedPass!123' }, studentToken2);
    assert.equal(changed.status, 200);
    const oldSession = await fetch(`http://127.0.0.1:${port}/api/auth/me`, { headers: { authorization: `Bearer ${studentToken2}` } });
    assert.equal(oldSession.status, 401);
    const changedLogin = await post('/api/auth/login', { email: studentEmail, password: 'ChangedPass!123' });
    assert.equal(changedLogin.status, 200);

    const facultyMissingEmployee = await post('/api/auth/register', {
      name: 'Missing Employee', email: `faculty-missing-employee-${randomUUID()}@college.edu`, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'FACULTY', designation: 'Assistant Professor',
    });
    assert.equal(facultyMissingEmployee.status, 400);

    const facultyMissingDepartment = await post('/api/auth/register', {
      name: 'Missing Department', email: `faculty-missing-department-${randomUUID()}@college.edu`, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, role: 'FACULTY', employeeId: `EMP-${randomUUID()}`, designation: 'Assistant Professor',
    });
    assert.equal(facultyMissingDepartment.status, 400);

    const facultyMissingDesignation = await post('/api/auth/register', {
      name: 'Missing Designation', email: `faculty-missing-designation-${randomUUID()}@college.edu`, phone: '9876543211', password: 'FacultyPass!123',
      collegeId: collegeA, department: 'Computer Science', role: 'FACULTY', employeeId: `EMP-${randomUUID()}`,
    });
    assert.equal(facultyMissingDesignation.status, 400);
  } finally {
    server?.kill();
    await pool.query('DELETE FROM colleges WHERE id=$1 OR id=$2', [collegeA, collegeB]);
    await pool.end();
  }
});

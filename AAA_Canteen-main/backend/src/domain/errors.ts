export class HttpError extends Error { constructor(public status: number, message: string) { super(message); this.name='HttpError'; } }
export function assertTransition(from: string, to: string): void {
  const allowed: Record<string,string[]> = { PLACED:['ACCEPTED','CANCELLED'], ACCEPTED:['PREPARING','CANCELLED'], PREPARING:['READY'], READY:['COLLECTED'] };
  if (!allowed[from]?.includes(to)) throw new HttpError(409, `Cannot move order from ${from} to ${to}.`);
}
export function computeClosingStock(opening: number, received: number, used: number, wastage: number): number {
  const values=[opening,received,used,wastage];
  if(values.some(v=>!Number.isFinite(v)||v<0)) throw new HttpError(400,'Stock values must be non-negative numbers.');
  const closing=opening+received-used-wastage;
  if(closing < 0) throw new HttpError(409,'Usage and wastage cannot exceed available stock.');
  return Number(closing.toFixed(3));
}
export function canAccessCollege(userCollegeId: string|null, targetCollegeId: string, roles: string[]): boolean {
 return roles.includes('SUPER_ADMIN') || userCollegeId === targetCollegeId;
}

import { ForbiddenException, Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common'; import { Chess } from 'chess.js'; import { randomBytes } from 'crypto'; import { MESSAGE } from '../../../common/messages/messages.constant'; import { MatchesAbstractDao } from '../dao/matches.abstract.dao'; import { CreateMatchDto, MakeMoveDto } from '../dto/match.dto'; import { MatchesAbstractService } from './matches.abstract.service';
@Injectable()
export class MatchesService implements MatchesAbstractService {
 constructor(private readonly dao: MatchesAbstractDao) {}
 private view(match: any) {
  return {
   id: String(match._id),
   code: match.code,
   white: String(match.white),
   black: match.black ? String(match.black) : null,
   fen: match.fen,
   moves: match.moves,
   status: match.status,
   result: match.result,
   endReason: match.endReason,
   timeControl: match.timeControl ?? null,
   whiteTimeMs: match.whiteTimeMs ?? null,
   blackTimeMs: match.blackTimeMs ?? null,
   turnStartedAt: match.turnStartedAt ?? null,
   drawOfferBy: match.drawOfferBy ?? null,
   updatedAt: match.updatedAt ?? null,
  };
 }
 private allowed(match: any, userId: string) {
  return String(match.white) === userId || String(match.black) === userId;
 }
 private replay(moves: string[]) {
  const game = new Chess();
  moves.forEach(m => game.move(m));
  return game;
 }
 async quit(userId: string, id: string) {
  // A player may join while a waiting room is being cancelled. Re-read on
  // conflict so that the resulting active match is awarded correctly.
  for (let attempt = 0; attempt < 2; attempt++) {
   const match = await this.dao.findById(id);
   if (!match) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
   if (!this.allowed(match, userId)) throw new ForbiddenException(MESSAGE.MATCH.NOT_PLAYER);
   if (match.status === 'finished' || match.status === 'cancelled') return this.view(match);
   const result = match.status === 'active' ? (String(match.white) === userId ? '0-1' : '1-0') : null;
   const updated = await this.dao.finish(id, match.status, result, match.status === 'active' ? 'resignation' : 'cancelled');
   if (updated) return this.view(updated);
  }
  throw new ConflictException(MESSAGE.MATCH.CLOSED);
 }
 async create(userId: string, dto?: CreateMatchDto) {
  let code = '';
  do {
   code = randomBytes(3).toString('hex').toUpperCase();
  } while (await this.dao.findByCode(code));
  const tc = dto?.timeControl ? { initialMs: dto.timeControl.initialMs, incrementMs: dto.timeControl.incrementMs } : null;
  return this.view(await this.dao.create({
   code,
   white: userId,
   fen: new Chess().fen(),
   moves: [],
   status: 'waiting',
   timeControl: tc,
   whiteTimeMs: tc ? tc.initialMs : null,
   blackTimeMs: tc ? tc.initialMs : null,
   turnStartedAt: null,
   drawOfferBy: null,
  }));
 }
 async join(userId: string, code: string) {
  const found = await this.dao.findByCode(code);
  if (!found) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
  if (found.status === 'finished' || found.status === 'cancelled') throw new ConflictException(MESSAGE.MATCH.CLOSED);
  if (this.allowed(found, userId)) return this.view(found);
  if (found.status !== 'waiting') throw new ConflictException(MESSAGE.MATCH.CLOSED);
  if (found.black) throw new ConflictException(MESSAGE.MATCH.FULL);
  const match = await this.dao.join(String(found._id), userId);
  if (!match) throw new ConflictException(MESSAGE.MATCH.FULL);
  return this.view(match);
 }
 async get(userId: string, id: string) {
  const match = await this.dao.findById(id);
  if (!match) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
  if (!this.allowed(match, userId)) throw new ForbiddenException();
  return this.view(match);
 }
 private summarizeStats(userId: string, finished: any[]) {
  let wins = 0, draws = 0, losses = 0;
  for (const m of finished) {
   if (m.result === '1/2-1/2') draws++;
   else if ((String(m.white) === userId && m.result === '1-0') || (String(m.black) === userId && m.result === '0-1')) wins++;
   else if (m.result) losses++;
  }
  const played = wins + draws + losses;
  return { played, wins, draws, losses, winRate: played > 0 ? Math.round((wins / played) * 100) : 0 };
 }
 private async finishedForUser(userId: string) {
  if (this.dao.listFinishedForUser) return this.dao.listFinishedForUser(userId);
  const rows = await this.dao.listForUser(userId, 100);
  return rows.filter(m => m.status === 'finished');
 }
 async comparePlayers(viewerId: string, targetId: string) {
  const sameUser = viewerId === targetId;
  const [viewerFinished, targetFinished] = sameUser
   ? [await this.finishedForUser(viewerId), [] as any[]]
   : await Promise.all([this.finishedForUser(viewerId), this.finishedForUser(targetId)]);
  const myStats = this.summarizeStats(viewerId, viewerFinished);
  const stats = sameUser ? myStats : this.summarizeStats(targetId, targetFinished);
  let viewerWins = 0, targetWins = 0, draws = 0;
  if (!sameUser) {
   for (const m of viewerFinished) {
    const white = String(m.white), black = String(m.black);
    const isH2H = (white === viewerId && black === targetId) || (white === targetId && black === viewerId);
    if (!isH2H) continue;
    if (m.result === '1/2-1/2') draws++;
    else if ((white === viewerId && m.result === '1-0') || (black === viewerId && m.result === '0-1')) viewerWins++;
    else if (m.result) targetWins++;
   }
  }
  return { stats, myStats, headToHead: { played: viewerWins + targetWins + draws, viewerWins, targetWins, draws } };
 }
 async list(userId: string) {
  const rows = await this.dao.listForUser(userId, 20);
  const active = rows.find(m => m.status === 'active' || m.status === 'waiting');
  const finished = rows.filter(m => m.status === 'finished');
  const summary = this.summarizeStats(userId, finished);
  return {
   active: active ? this.view(active) : null,
   recent: finished.slice(0, 10).map(m => this.view(m)),
   stats: { wins: summary.wins, draws: summary.draws, losses: summary.losses },
  };
 }
 async move(userId: string, id: string, dto: MakeMoveDto) {
  const match = await this.dao.findById(id);
  if (!match) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
  if (!this.allowed(match, userId) || match.status !== 'active') throw new ForbiddenException();
  const game = this.replay(match.moves);
  const mover = game.turn();
  const expected = mover === 'w' ? String(match.white) : String(match.black);
  if (expected !== userId) throw new ForbiddenException(MESSAGE.MATCH.NOT_YOUR_TURN);

  let extra: Record<string, unknown> = {};
  if (match.timeControl) {
   const now = Date.now();
   let whiteTimeMs = match.whiteTimeMs ?? match.timeControl.initialMs;
   let blackTimeMs = match.blackTimeMs ?? match.timeControl.initialMs;
   if (match.moves.length >= 1 && match.turnStartedAt) {
    const elapsed = Math.max(0, now - new Date(match.turnStartedAt).getTime());
    if (mover === 'w') {
     whiteTimeMs -= elapsed;
     if (whiteTimeMs <= 0) {
      const timedOut = await this.dao.finish(id, 'active', '0-1', 'timeout', { whiteTimeMs: 0, blackTimeMs });
      return this.view(timedOut ?? match);
     }
     whiteTimeMs += match.timeControl.incrementMs;
    } else {
     blackTimeMs -= elapsed;
     if (blackTimeMs <= 0) {
      const timedOut = await this.dao.finish(id, 'active', '1-0', 'timeout', { whiteTimeMs, blackTimeMs: 0 });
      return this.view(timedOut ?? match);
     }
     blackTimeMs += match.timeControl.incrementMs;
    }
   }
   extra = { whiteTimeMs, blackTimeMs, turnStartedAt: new Date(now) };
  }

  let move;
  try {
   move = game.move({ from: dto.from, to: dto.to, promotion: dto.promotion ?? 'q' });
  } catch {
   throw new BadRequestException(MESSAGE.MATCH.INVALID_MOVE);
  }
  const status = game.isGameOver() ? 'finished' : 'active';
  const result = game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : game.isDraw() ? '1/2-1/2' : null;
  const updated = await this.dao.savePosition(id, game.fen(), [...match.moves, move.san], status, result, extra);
  if (!updated) throw new ConflictException(MESSAGE.MATCH.INVALID_MOVE);
  return this.view(updated);
 }
 async draw(userId: string, id: string, action: 'offer' | 'accept' | 'decline') {
  const match = await this.dao.findById(id);
  if (!match) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
  if (!this.allowed(match, userId)) throw new ForbiddenException(MESSAGE.MATCH.NOT_PLAYER);
  if (match.status !== 'active') throw new ConflictException(MESSAGE.MATCH.CLOSED);
  if (action === 'offer') {
   const updated = await this.dao.setDrawOffer(id, userId);
   if (!updated) throw new ConflictException(MESSAGE.MATCH.CLOSED);
   return this.view(updated);
  }
  if (!match.drawOfferBy || String(match.drawOfferBy) === userId) {
   throw new BadRequestException(MESSAGE.MATCH.CLOSED);
  }
  if (action === 'accept') {
   const updated = await this.dao.finish(id, 'active', '1/2-1/2', 'agreement');
   if (!updated) throw new ConflictException(MESSAGE.MATCH.CLOSED);
   return this.view(updated);
  }
  const updated = await this.dao.setDrawOffer(id, null);
  if (!updated) throw new ConflictException(MESSAGE.MATCH.CLOSED);
  return this.view(updated);
 }
 async claimTimeout(userId: string, id: string) {
  const match = await this.dao.findById(id);
  if (!match) throw new NotFoundException(MESSAGE.MATCH.NOT_FOUND);
  if (!this.allowed(match, userId)) throw new ForbiddenException(MESSAGE.MATCH.NOT_PLAYER);
  if (match.status !== 'active' || !match.timeControl || match.moves.length < 1 || !match.turnStartedAt) {
   return this.view(match);
  }
  const game = this.replay(match.moves);
  const turn = game.turn();
  const elapsed = Math.max(0, Date.now() - new Date(match.turnStartedAt).getTime());
  const whiteTimeMs = match.whiteTimeMs ?? match.timeControl.initialMs;
  const blackTimeMs = match.blackTimeMs ?? match.timeControl.initialMs;
  const remaining = (turn === 'w' ? whiteTimeMs : blackTimeMs) - elapsed;
  if (remaining > 0) return this.view(match);
  const updated = await this.dao.finish(
   id,
   'active',
   turn === 'w' ? '0-1' : '1-0',
   'timeout',
   turn === 'w' ? { whiteTimeMs: 0, blackTimeMs } : { whiteTimeMs, blackTimeMs: 0 },
  );
  return this.view(updated ?? match);
 }
}

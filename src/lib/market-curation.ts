import { type Actor, HttpError, needOwner } from "./access";

export function sharedTrendsWorkspaceId() {
  return process.env.MARKET_TRENDS_WORKSPACE_ID?.trim() || null;
}
export function canCurateMarket(actor: Actor) {
  const ids=(process.env.MARKET_CURATOR_USER_IDS??"").split(",").map(id=>id.trim()).filter(Boolean);
  return actor.role==="OWNER" && Boolean(sharedTrendsWorkspaceId()) && ids.includes(actor.userId);
}
export function needMarketCurator(actor: Actor) {
  needOwner(actor);
  if(!canCurateMarket(actor)) throw new HttpError(403,"Impor Google Trends hanya tersedia untuk pengelola Bassniff. Data kurasi dapat langsung Anda gunakan.");
}

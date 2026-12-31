// Builds live, safe MongoDB context for Buzzer AI (fixtures, live scores, user prediction stats, leagues, trending tags).
const mongoose = require('mongoose');
const Match = require('../models/Match');
const Prediction = require('../models/Prediction');
const League = require('../models/League');
const Post = require('../models/Post');

const fmtDate = d => {
  try { return new Date(d).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; } catch { return ''; }
};

function computeStats(preds) {
  const settled = preds.filter(p => p.points !== null && p.points !== undefined);
  const correct = settled.filter(p => p.points > 0).length;
  const exact = settled.filter(p => p.points >= 5).length;
  const totalPts = settled.reduce((n, p) => n + (Number(p.points) || 0), 0);
  let streak = 0;
  for (const p of settled) {
    if (p.points > 0) streak++;
    else break;
  }
  const accuracy = settled.length ? Math.round((correct / settled.length) * 100) : 0;
  return { totalPredictions: preds.length, settled: settled.length, correct, exact, totalPoints: totalPts, accuracy, streak };
}

function extractTrendingTags(posts, limit = 8) {
  const counts = new Map();
  for (const p of posts) {
    const tags = String(p.text || '').toLowerCase().match(/#[a-z0-9_]{2,32}/g) || [];
    for (const t of new Set(tags)) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([tag, count]) => ({ tag, count }));
}

async function buildAiContext(user) {
  if (mongoose.connection.readyState !== 1) return '';
  const now = new Date();
  const since48h = new Date(now.getTime() - 48 * 3600e3);

  try {
    const [liveMatches, upcomingMatches, recentResults, recentPosts, userPreds, userLeagues] = await Promise.all([
      Match.find({ live: true }).sort({ kickoff: 1 }).limit(8).select('league home away liveHome liveAway liveMinute').lean(),
      Match.find({ status: 'upcoming', live: { $ne: true }, kickoff: { $gte: now } }).sort({ kickoff: 1 }).limit(10).select('league home away kickoff').lean(),
      Match.find({ status: 'finished' }).sort({ kickoff: -1 }).limit(8).select('league home away homeScore awayScore kickoff').lean(),
      Post.find({ status: 'published', visibility: 'public', createdAt: { $gte: since48h } }).sort({ _id: -1 }).limit(100).select('text').lean(),
      user?._id ? Prediction.find({ user: user._id }).sort({ updatedAt: -1 }).limit(100).select('match home away points').lean() : [],
      user?._id ? League.find({ members: user._id }).select('name code members').limit(5).lean() : []
    ]);

    const lines = [];
    if (liveMatches.length) {
      lines.push('LIVE MATCHES RIGHT NOW:');
      liveMatches.forEach(m => lines.push(`- ${m.league ? `[${m.league}] ` : ''}${m.home} ${m.liveHome ?? 0}-${m.liveAway ?? 0} ${m.away}${m.liveMinute ? ` (${m.liveMinute}')` : ''}`));
    }
    if (upcomingMatches.length) {
      lines.push('UPCOMING FIXTURES:');
      upcomingMatches.forEach(m => lines.push(`- ${m.league ? `[${m.league}] ` : ''}${m.home} vs ${m.away} (${fmtDate(m.kickoff)})`));
    }
    if (recentResults.length) {
      lines.push('RECENT RESULTS:');
      recentResults.forEach(m => lines.push(`- ${m.league ? `[${m.league}] ` : ''}${m.home} ${m.homeScore}-${m.awayScore} ${m.away}`));
    }
    const tags = extractTrendingTags(recentPosts);
    if (tags.length) {
      lines.push('TRENDING HASHTAGS (48h): ' + tags.map(t => `${t.tag} (${t.count})`).join(', '));
    }
    if (user) {
      const stats = computeStats(userPreds);
      lines.push(`CURRENT USER (@${user.username}): predPoints=${user.predPoints || stats.totalPoints}, karma=${user.karma || 0}, settled=${stats.settled}, correct=${stats.correct}, exact=${stats.exact}, accuracy=${stats.accuracy}%, streak=${stats.streak}.`);
      if (userLeagues.length) {
        lines.push('USER PRIVATE LEAGUES: ' + userLeagues.map(l => `${l.name} (${l.members?.length || 0} members)`).join(', '));
      }
    }
    return lines.join('\n').slice(0, 3500);
  } catch {
    return '';
  }
}

module.exports = { buildAiContext, computeStats, extractTrendingTags };

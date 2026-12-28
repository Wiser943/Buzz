// Adds sport hashtags to a post when the author used none and the text clearly mentions a sport (rule-based, no external service).
const SPORTS = [
  ['#football', /\b(football|soccer|premier league|epl|la liga|serie a|bundesliga|ligue 1|champions league|uefa|fifa|world cup|afcon|super eagles|striker|midfielder|arsenal|chelsea|liverpool|man(chester)? (united|city)|tottenham|barcelona|real madrid|messi|ronaldo|haaland|salah)\b/i],
  ['#basketball', /\b(basketball|nba|wnba|lakers|celtics|warriors|lebron|curry|dunk|three-pointer)\b/i],
  ['#tennis', /\b(tennis|wimbledon|grand slam|atp|wta|us open|roland garros|australian open)\b/i],
  ['#boxing', /\b(boxing|boxer|heavyweight|knockout|wbc|wba|ibf)\b/i],
  ['#mma', /\b(mma|ufc|octagon|submission)\b/i],
  ['#f1', /\b(formula 1|formula one|f1|grand prix|verstappen|hamilton|ferrari|red bull racing)\b/i],
  ['#athletics', /\b(athletics|sprinter|marathon|100m|200m|olympics|olympic)\b/i],
  ['#cricket', /\b(cricket|ipl|wicket|test match|t20)\b/i],
  ['#rugby', /\b(rugby|six nations|try line)\b/i]
];
function apply(text) {
  const t = String(text || '');
  if (!t.trim() || /(^|\s)#\w+/.test(t)) return t;               // the author chose their own tags
  const tags = SPORTS.filter(([, re]) => re.test(t)).map(([tag]) => tag).slice(0, 2);
  return tags.length && t.length + tags.join(' ').length + 2 <= 5000 ? t + '\n' + tags.join(' ') : t;
}
module.exports = { apply };

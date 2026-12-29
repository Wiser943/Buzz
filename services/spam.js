// Simple anti-spam rules for posts. Verified members and people with 50+ karma are trusted and skip most checks.
const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(com|net|org|ng|io|co|info|xyz|ru|top|click|link|site|online)\b/i;
async function checkPost(user, text, Post) {
  const trusted = user.isVerified || (user.karma || 0) >= 50, ageH = (Date.now() - new Date(user.createdAt || 0)) / 36e5, isNew = ageH < 24;
  const links = (text.match(/https?:\/\//gi) || []).length;
  if (!trusted && isNew && URL_RE.test(text)) return { reject: 'New accounts cannot post links in their first 24 hours.' };
  if (!trusted && links >= 3) return { reject: 'Too many links in one post.' };
  const letters = text.replace(/[^a-z]/gi, '');
  if (!trusted && letters.length > 25 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.8) return { reject: 'Please do not write everything in capital letters.' };
  if (text.length >= 10 && await Post.exists({ author: user._id, text, createdAt: { $gt: new Date(Date.now() - 3600e3) } })) return { reject: 'You already posted that. Try something new.' };
  if (!trusted && isNew && (await Post.countDocuments({ author: user._id, createdAt: { $gt: new Date(Date.now() - 3600e3) } })) >= 5) return { reject: 'New accounts can post 5 times per hour. Try again later.' };
  return {};
}
module.exports = { checkPost };

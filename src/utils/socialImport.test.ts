import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SocialImportError,
  composePostText,
  detectImportPlatformFromUrl,
  extractTweetTextFromOembedHtml,
  extractXTweetId,
  extractYouTubeVideoId,
  getOAuthCallbackUrl,
  normalizeSocialHandle,
  parseAllowedSocialUrl,
  parseYouTubeAtomFeed,
  resolveTikTokRedirectTarget,
} from '../server/socialImportService.ts';

test('rejects private/loopback/untrusted URLs to block SSRF', () => {
  const blocked = [
    'http://127.0.0.1:3000/api/pipeline/health',
    'http://169.254.169.254/latest/meta-data',
    'https://localhost:8080/test',
    'https://evil.example.com/watch?v=dQw4w9WgXcQ',
    'javascript:alert(1)',
    'https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ',
  ];

  for (const bad of blocked) {
    assert.throws(() => parseAllowedSocialUrl(bad), SocialImportError);
  }
});

test('detects platforms and extracts video/tweet IDs on allowlisted hosts', () => {
  assert.equal(
    detectImportPlatformFromUrl('https://youtu.be/m4sSThxGQL4'),
    'YouTube'
  );
  assert.equal(
    detectImportPlatformFromUrl('https://x.com/jack/status/20'),
    'X'
  );
  assert.equal(
    detectImportPlatformFromUrl('https://www.tiktok.com/@tiktok/video/7106594312292453675'),
    'TikTok'
  );
  assert.equal(
    detectImportPlatformFromUrl('https://www.instagram.com/p/C123456789/'),
    'Instagram'
  );

  const ytWatch = parseAllowedSocialUrl('https://www.youtube.com/watch?v=m4sSThxGQL4', 'YouTube');
  assert.equal(extractYouTubeVideoId(ytWatch.url), 'm4sSThxGQL4');

  const ytShorts = parseAllowedSocialUrl('https://youtube.com/shorts/abcDEF12345', 'YouTube');
  assert.equal(extractYouTubeVideoId(ytShorts.url), 'abcDEF12345');

  const xPost = parseAllowedSocialUrl('https://twitter.com/jack/status/20', 'X');
  assert.equal(extractXTweetId(xPost.url), '20');

  assert.throws(
    () => parseAllowedSocialUrl('https://x.com/jack/status/20', 'YouTube'),
    SocialImportError
  );
});

test('normalizes valid handles and rejects unsafe handle characters', () => {
  assert.deepEqual(normalizeSocialHandle('YouTube', '@mkbhd'), { handle: 'mkbhd' });
  assert.deepEqual(
    normalizeSocialHandle('YouTube', 'https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ'),
    { handle: 'UCBJycsmduvYEL83R_U4JriQ', channelId: 'UCBJycsmduvYEL83R_U4JriQ' }
  );
  assert.deepEqual(normalizeSocialHandle('X', 'https://x.com/jack'), { handle: 'jack' });

  assert.throws(() => normalizeSocialHandle('X', '../admin?foo=bar'), SocialImportError);
  assert.throws(() => normalizeSocialHandle('YouTube', ''), SocialImportError);
});

test('extracts plain text cleanly from X oEmbed HTML and strips scripts', () => {
  const html =
    '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Great screen &amp; fast battery! <a href="https://t.co/abc">pic.twitter.com/abc</a></p>&mdash; User (@user) <script>alert(1)</script></blockquote>';
  const extracted = extractTweetTextFromOembedHtml(html);
  assert.equal(extracted, 'Great screen & fast battery! pic.twitter.com/abc');
  assert.equal(extracted.includes('<'), false);
});

test('parses YouTube channel Atom XML feed entries cleanly', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed>
    <title>Test Tech Channel</title>
    <author><name>Test Tech</name><uri>https://www.youtube.com/channel/UC12345678901234567890</uri></author>
    <entry>
      <yt:videoId>vid1234567</yt:videoId>
      <title>Phone Camera Review</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=vid1234567"/>
      <published>2026-12-01T12:00:00+00:00</published>
      <media:group>
        <media:description>Camera is crisp &amp; bright, though battery drains fast.</media:description>
        <media:community><media:statistics views="4200"/></media:community>
      </media:group>
    </entry>
  </feed>`;
  const feed = parseYouTubeAtomFeed(sampleXml);
  assert.equal(feed.channelTitle, 'Test Tech Channel');
  assert.equal(feed.entries.length, 1);
  assert.equal(feed.entries[0].videoId, 'vid1234567');
  assert.equal(feed.entries[0].views, 4200);
  assert.match(feed.entries[0].description, /Camera is crisp & bright/);
});

test('builds OAuth callback URL matching route pattern', () => {
  assert.equal(
    getOAuthCallbackUrl('Instagram', 'https://example.run.app'),
    'https://example.run.app/api/social/oauth/instagram/callback'
  );
  assert.equal(
    getOAuthCallbackUrl('X', 'https://example.run.app'),
    'https://example.run.app/api/social/oauth/x/callback'
  );
});

import {
  extractInstagramPostFromExaItem,
  extractInstagramPostFromJina,
  getAgentReachSkillStatus,
  isReadablePublicWebContent,
  parseExaMcpPayload,
  parseJinaReaderResponse,
  parseYouTubeSearchHtml,
  vttToText,
} from '../server/agentReachService.ts';

test('resolves relative TikTok redirects and avoids double punctuation in composePostText', () => {
  const base = new URL('https://vm.tiktok.com/ZM123456/');
  const rel = resolveTikTokRedirectTarget(base, '/@creator/video/7106594312292453675');
  assert.equal(rel.toString(), 'https://vm.tiktok.com/@creator/video/7106594312292453675');

  const questionText = composePostText('Is Motorola... Back?', 'Out of nowhere this phone shines');
  assert.equal(questionText, 'Is Motorola... Back? Out of nowhere this phone shines');
  assert.equal(questionText.includes('?.'), false);
});

test('Agent-Reach Exa MCP & Instagram parsers extract clean post captions and reject login walls', () => {
  const ssePayload = [
    'event: message',
    'data: {"result":{"content":[{"type":"text","text":"Title: Instagram\\nURL: https://www.instagram.com/p/DWm0UOZgVVf/\\nPublished: 2026-04-01T22:54:39.000Z\\nAuthor: N/A\\nHighlights:\\nInstagram\\n\\nnasa\\n\\nnasa\\n\\n36w\\n\\nLiftoff! Artemis II launches smoothly."}]}}',
  ].join('\n');

  const items = parseExaMcpPayload(ssePayload);
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://www.instagram.com/p/DWm0UOZgVVf/');

  const igExa = extractInstagramPostFromExaItem(items[0]);
  assert.ok(igExa);
  assert.equal(igExa.id, 'DWm0UOZgVVf');
  assert.equal(igExa.authorHandle, 'nasa');
  assert.equal(igExa.caption, 'Liftoff! Artemis II launches smoothly.');

  const igExaWithFollow = extractInstagramPostFromExaItem({
    title: 'Instagram',
    url: 'https://www.instagram.com/p/C9xyz12345/',
    author: null,
    publishedAt: null,
    text: 'nasa\n• Follow\n---\nSpace jellyfish spotted over orbit!',
  });
  assert.ok(igExaWithFollow);
  assert.equal(igExaWithFollow.caption, 'Space jellyfish spotted over orbit!');

  const jinaInline = parseJinaReaderResponse(
    'https://www.instagram.com/p/DWm0UOZgVVf/',
    'Title: NASA on Instagram: "Liftoff. The Artemis II mission launches."URL Source: https://www.instagram.com/p/DWm0UOZgVVf/Markdown Content:![Image 1: nasa\'s profile picture](https://scontent.cdninstagram.com/avatar.jpg)* * *[![Image 2: nasa\'s profile picture](https://scontent.cdninstagram.com/avatar.jpg)](https://www.instagram.com/nasa/)Liftoff. The Artemis II mission launches.'
  );
  const igJinaInline = extractInstagramPostFromJina('https://www.instagram.com/p/DWm0UOZgVVf/', jinaInline);
  assert.ok(igJinaInline);
  assert.equal(igJinaInline.authorName, 'NASA');
  assert.equal(igJinaInline.caption, 'Liftoff. The Artemis II mission launches.');
  assert.equal(igJinaInline.caption.includes('![Image'), false);

  const jinaOk = parseJinaReaderResponse(
    'https://www.instagram.com/p/DWm0UOZgVVf/',
    'Title: NASA on Instagram: "Liftoff. The Artemis II mission launches."\nPublished Time: 2026-04-01T22:54:39.000Z\nMarkdown Content:\nLiftoff. The Artemis II mission launches.'
  );
  const igJina = extractInstagramPostFromJina('https://www.instagram.com/p/DWm0UOZgVVf/', jinaOk);
  assert.ok(igJina);
  assert.equal(igJina.authorName, 'NASA');
  assert.equal(igJina.caption, 'Liftoff. The Artemis II mission launches.');

  const loginWall = parseJinaReaderResponse(
    'https://www.instagram.com/nasa/',
    'Title: Login • Instagram\nMarkdown Content:\nLog into Instagram\nMobile number, username or email\nForgot password?'
  );
  assert.equal(isReadablePublicWebContent(loginWall.title, loginWall.text), false);
  assert.equal(extractInstagramPostFromJina('https://www.instagram.com/nasa/', loginWall), null);
});

test('Agent-Reach YouTube search ytInitialData and WebVTT transcript parsers work cleanly', () => {
  const fakeHtml = `<script>var ytInitialData = {"contents":{"twoColumnSearchResultsRenderer":{"primaryContents":{"sectionListRenderer":{"contents":[{"itemSectionRenderer":{"contents":[{"videoRenderer":{"videoId":"abc12345678","title":{"runs":[{"text":"Flagship Camera Test"}]},"ownerText":{"runs":[{"text":"TechLab","navigationEndpoint":{"browseEndpoint":{"canonicalBaseUrl":"/@techlab"}}}]},"viewCountText":{"simpleText":"12,500 views"},"detailedMetadataSnippets":[{"snippetText":{"runs":[{"text":"Low light photos look crisp."}]}}]}}]}}]}}}}};</script>`;
  const hits = parseYouTubeSearchHtml(fakeHtml, 5);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].videoId, 'abc12345678');
  assert.equal(hits[0].author, 'TechLab');
  assert.equal(hits[0].views, 12500);
  assert.equal(hits[0].snippet, 'Low light photos look crisp.');

  const vtt = [
    'WEBVTT',
    '',
    '00:00:01.000 --> 00:00:03.000',
    '<c>Great screen</c>',
    '',
    '00:00:03.000 --> 00:00:05.000',
    'Great screen',
    '',
    '00:00:05.000 --> 00:00:07.000',
    'Battery life is weak.',
  ].join('\n');
  assert.equal(vttToText(vtt), 'Great screen\nBattery life is weak.');

  const status = getAgentReachSkillStatus();
  assert.equal(status.skill.name, 'agent-reach');
  assert.ok(status.channels.some((c) => c.platform === 'Instagram' && c.ready));
  assert.ok(status.channels.some((c) => c.platform === 'X' && c.ready));
  assert.ok(status.channels.some((c) => c.platform === 'YouTube' && c.ready));
});


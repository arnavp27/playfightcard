// Everything you are likely to want to change lives here.
export const APP = {
  title: 'FIGHT CARD',          // working title, shown on the poster and in the video
  fileName: 'fight-card',       // start of the saved video's file name
  site: '',                     // where people can play it: goes into the caption for the post. tools/publish.py fills it in for the public version
  fps: 30,                      // frame rate of the recorded video
  videoBits: 6_000_000,
  audioBits: 128_000,
  posterSeconds: 3,             // how long each trio of fighters stays on the front page
  maxSeconds: 240,              // a take stops itself here; Reels and TikTok both accept this length
};

// The video frame. All drawing uses these units.
export const W = 720, H = 1280;

// Instagram and TikTok cover the top, the bottom and the lower right with their own buttons.
export const SAFE = { top: 154, bottom: 1024, right: 610 };

export const INK = '#14110F', BONE = '#F4EDE0', YELLOW = '#FFC91F', RED = '#E5382A';

// Flat printing-ink colours for the backs of the cards.
export const FIELD = {
  amber: '#F5AE24', red: '#E4402F', orange: '#F0812B', violet: '#8A63DE', teal: '#25AE9C', pink: '#F07BAA',
  sky: '#58B2EC', sand: '#E0C08C', green: '#4BB257', cobalt: '#3C6BEA', night: '#2A376B', bone: '#CFC8BA',
};

import { describe, expect, it } from "vitest";
import { pickSocialLinks, readSocialLink } from "./social-links";

describe(readSocialLink, () => {
  it.each([
    ["https://twitter.com/emberclay?ref_src=twsrc%5Etfw", "x", "https://x.com/emberclay"],
    ["http://mobile.twitter.com/emberclay/", "x", "https://x.com/emberclay"],
    [
      "https://br.linkedin.com/company/ember-clay/posts/?feedView=all",
      "linkedin",
      "https://www.linkedin.com/company/ember-clay",
    ],
    [
      "https://www.linkedin.com/in/ana-souza?trk=profile-badge",
      "linkedin",
      "https://www.linkedin.com/in/ana-souza",
    ],
    [
      "https://instagram.com/ember.clay/?hl=en&igsh=MzRlODBi",
      "instagram",
      "https://www.instagram.com/ember.clay",
    ],
    ["https://www.threads.net/@emberclay", "threads", "https://www.threads.com/@emberclay"],
    ["https://www.tiktok.com/@ember.clay?lang=en", "tiktok", "https://www.tiktok.com/@ember.clay"],
    [
      "https://www.youtube.com/emberclay?sub_confirmation=1",
      "youtube",
      "https://www.youtube.com/emberclay",
    ],
    [
      "https://m.youtube.com/channel/UC29ju8bIPH5as8OGnQzwJyA/videos",
      "youtube",
      "https://www.youtube.com/channel/UC29ju8bIPH5as8OGnQzwJyA",
    ],
    ["https://github.com/orgs/emberclay", "github", "https://github.com/emberclay"],
    ["https://pt-br.facebook.com/emberclay/", "facebook", "https://www.facebook.com/emberclay"],
    [
      "https://www.facebook.com/profile.php?id=100064&ref=page",
      "facebook",
      "https://www.facebook.com/profile.php?id=100064",
    ],
    [
      "https://www.facebook.com/pages/Ember-Clay/12200497?fref=ts",
      "facebook",
      "https://www.facebook.com/pages/Ember-Clay/12200497",
    ],
    ["https://bsky.app/profile/ember.example", "bluesky", "https://bsky.app/profile/ember.example"],
    ["https://discord.com/invite/aB3dE", "discord", "https://discord.gg/aB3dE"],
    ["https://wa.me/5511999990000?text=Oi", "whatsapp", "https://wa.me/5511999990000"],
    [
      "https://api.whatsapp.com/send?phone=%2B55+11+99999-0000&text=Oi",
      "whatsapp",
      "https://wa.me/5511999990000",
    ],
    [
      "https://www.whatsapp.com/channel/0029Vb5YSjc4",
      "whatsapp",
      "https://whatsapp.com/channel/0029Vb5YSjc4",
    ],
    ["https://telegram.me/emberclay", "telegram", "https://t.me/emberclay"],
    ["https://www.pinterest.co.uk/emberclay/", "pinterest", "https://www.pinterest.com/emberclay"],
    ["https://old.reddit.com/r/emberclay/", "reddit", "https://www.reddit.com/r/emberclay"],
    ["https://mastodon.social/@emberclay", "mastodon", "https://mastodon.social/@emberclay"],
    ["https://www.twitch.tv/emberclay", "twitch", "https://www.twitch.tv/emberclay"],
    ["https://medium.com/@emberclay?source=footer", "medium", "https://medium.com/@emberclay"],
    ["https://emberclay.medium.com/", "medium", "https://emberclay.medium.com"],
  ])("reads the account in %s", (address, network, url) => {
    expect(readSocialLink(address)).toStrictEqual({ network, url });
  });

  it.each([
    "https://twitter.com/intent/tweet?url=https://ember.example",
    "https://x.com/share?text=Kilns",
    "https://x.com/emberclay/status/1967167095894098210",
    "https://www.linkedin.com/shareArticle?mini=true&url=https://ember.example",
    "https://www.linkedin.com/sharing/share-offsite/?url=https://ember.example",
    "https://www.linkedin.com/feed/update/urn:li:activity:7123/",
    "https://www.facebook.com/sharer/sharer.php?u=https://ember.example",
    "https://www.facebook.com/sharer.php?u=https://ember.example",
    "https://www.facebook.com/emberclay/posts/98765",
    "https://www.instagram.com/p/C1x2y3/",
    "https://www.instagram.com/reel/C1x2y3/",
    "https://www.tiktok.com/@emberclay/video/7301",
    "https://www.youtube.com/watch?v=ZAZWk07AHKc",
    "https://www.youtube.com/embed/ZAZWk07AHKc",
    "https://youtu.be/ZAZWk07AHKc",
    "https://www.pinterest.com/pin/create/button/?url=https://ember.example",
    "https://api.whatsapp.com/send?text=https://ember.example",
    "https://wa.me/?text=https://ember.example",
    "https://t.me/share/url?url=https://ember.example",
    "https://www.reddit.com/submit?url=https://ember.example",
    "https://bsky.app/intent/compose?text=Kilns",
    "https://github.com/emberclay/kiln-log",
    "https://medium.com/@emberclay/firing-slowly-3f2a",
    "https://business.facebook.com/emberclay",
    "https://notx.com/emberclay",
    "https://x.com/",
    "https://x.com@evil.example/emberclay",
    "https://ember.example/instagram.com/emberclay",
  ])("finds no account in %s", (address) => {
    expect(readSocialLink(address)).toBeNull();
  });
});

describe(pickSocialLinks, () => {
  const names = ["emberclay", "Ember & Clay"];

  it("keeps one account for each network, in the page's order", () => {
    expect(
      pickSocialLinks({
        links: [
          "https://ember.example/kilns",
          "https://www.instagram.com/emberclay/",
          "https://twitter.com/emberclay",
          "https://x.com/emberclay",
          "https://www.instagram.com/p/C1x2y3/",
        ],
        names,
      }),
    ).toStrictEqual(["https://www.instagram.com/emberclay", "https://x.com/emberclay"]);
  });

  it("tells the page's own account from the people it quotes", () => {
    expect(
      pickSocialLinks({
        links: [
          "https://x.com/some_potter",
          "https://x.com/another_potter",
          "https://x.com/EmberClayHQ",
          "https://github.com/contributor",
          "https://github.com/other-contributor",
          "https://github.com/ember-clay/kiln-log/issues",
        ],
        names,
      }),
    ).toStrictEqual(["https://x.com/EmberClayHQ", "https://github.com/ember-clay"]);
  });

  it("leaves a network out when nothing says which account is the page's", () => {
    expect(
      pickSocialLinks({
        links: [
          "https://x.com/some_potter",
          "https://x.com/another_potter",
          "https://github.com/someone/site-theme",
          "https://www.linkedin.com/in/the-founder/",
        ],
        names,
      }),
    ).toStrictEqual([]);
  });

  it("takes an only account under another name, and the first of several numbers", () => {
    expect(
      pickSocialLinks({
        links: [
          "https://www.tiktok.com/@thekilnpeople",
          "https://wa.me/5511999990000",
          "https://wa.me/5521999990000",
        ],
        names,
      }),
    ).toStrictEqual(["https://www.tiktok.com/@thekilnpeople", "https://wa.me/5511999990000"]);
  });

  it("takes a person's own profile on their own page", () => {
    expect(
      pickSocialLinks({ links: ["https://www.linkedin.com/in/ana-souza/"], names: ["anasouza"] }),
    ).toStrictEqual(["https://www.linkedin.com/in/ana-souza"]);
  });
});

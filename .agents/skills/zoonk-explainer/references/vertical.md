# The vertical version

![One frame of each style on a tall frame](vertical.jpg)

`--vertical` draws the same video at 1080 by 1920, for Reels and TikTok, with the same voices, music and times. Nothing is recorded again. It isn't a crop: the scenes still draw on the 1920 by 1080 stage, and the parts that matter are cut out of it, enlarged and put one over the other. The backdrop is painted again for the tall frame (white in a scene that calls none, so give every scene one), headlines are broken again to fill it, and the captions are in the picture, with the word being said in another color, so the file has no caption track.

## Steps

1. **See the stage with its coordinates:** `stills <folder> --grid --count 6`.
2. **Write `VERTICAL`** in `scenes.py`, beside `SCENES`. A scene that isn't in it shows everything it draws, small, which is only good when there's little on the stage.
3. **Look at every scene** with `stills <folder> --vertical --count 8`, then at one that moves with `render <folder> --vertical --draft --scenes intro`.
4. **Finish** with `render <folder> --vertical`, which saves `out/vertical.mp4`, and `check <folder> --vertical`.

## Say what it shows

Each scene has its shots, by when each one starts: `0`, a line's id, or a line's id and how far into it. A shot is a list of rows, from top to bottom, and a row is a list of boxes, `(left, top, right, bottom)` on the stage. The rows take all the room there is.

```python
VERTICAL = {
    "quiz": {
        0: [[(130, 290, 1790, 552)], [(160, 620, 1240, 920)]],
        "q2": [[(130, 290, 1790, 552)], [(1270, 552, 1710, 980)]],
        ("q2", 0.6): [[(1270, 552, 1710, 980)]],
    },
}
```

**What's in no box isn't shown,** and a box shows everything in it, so leave a little air around a thing and none of its neighbor. Paper, screens and stamps that are landing or leaving are shown whole, by the box where they rest. For anything else that flies in, such as a building kit's blocks, put its way in inside the box.

**Headlines place themselves,** at the top and in lines that fit: `slap_words` and `title` of 76 px or more, straight on the stage. So do `credit` and zoonk.com. None of them needs a box. Smaller words do, and so do big ones on a card, which have to be drawn inside a `Placed` or with `text`.

In a 3D style, a shot is `{"look": box}`: the part of the stage that the camera fills the frame with. Words that lie flat over the picture go in `above` or `below`, in rows like the others. Labels that point at something stay with the picture.

```python
VERTICAL = {
    "leak": {
        0: {"look": (550, 230, 1370, 1050)},
        "b2": {"above": [[(80, 860, 680, 1000)]], "look": (380, 40, 1460, 1060)},
    },
}
```

## What works on a phone

- **Show less at a time.** Two panels side by side become one after the other, each when it's talked about, or one over the other.
- A long strip gets a shot near its beginning and another near its end. Four options go two by two.
- Drop a drawing that the narrator has left behind.
- What must be read is at least 40 px high on the tall frame, and nothing is under 28.
- Keep it **under three minutes.** Instagram doesn't recommend longer reels to people who don't follow the account, and some TikTok accounts can't post them.
- There's no description to click there. When a video gets a vertical version, its script never says "the link is in the description".

The apps cover the edges with the profile, the buttons and the post's text, so `vertical.py` keeps everything between 262 and 1488 px from the top and leaves only the backdrop below. Don't move that limit to win room.

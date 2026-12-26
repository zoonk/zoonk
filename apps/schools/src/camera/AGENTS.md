# The camera

- **`useCamera` opens it** and says when it's refused, missing or stopped, and `CameraView` draws that.
- **`readFrames` reads in a worker** and rests as long as it works, so a phone stays cool. A new kind of paper is one more worker.
- **A frame is gone once it's read:** nothing keeps, draws or sends one. Only a box with words, on a test, is cut out and kept.

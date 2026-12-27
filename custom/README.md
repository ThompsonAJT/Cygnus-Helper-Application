# custom/ — your own art (never committed)

Drop images here to replace the default art in **your** build. Files are
matched by name, any image extension works:

| File name            | Replaces                         |
| -------------------- | -------------------------------- |
| `background.*`       | the full-page background         |
| `guide.*`            | the helper who pops up with tips |

Then run `npm run build`. Everything in this folder except this README is
git-ignored, so copyrighted or personal art stays on your machine.

Tips: backgrounds look best around 2560 px wide and under ~1 MB (WebP is
smallest). Guide images should have a transparent background.

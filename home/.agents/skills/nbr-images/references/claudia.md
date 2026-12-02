# Claudia

Claudia is the open AI pop-star character of claudia.gallery. The `claudia` MCP holds her canon,
public and read-only: `claudia_canon` gives her constants, her looks and the never-list, and
`get_record` gives how each film made its images. The canon's never-list holds here too.

Our Claudia keeps the canon's hair, streak and clip, with a rounder, softer face than the canon's
face sheet. That face lives in the two sheets below, not in words.

## References

Both sheets show the same face: a large smiling portrait, five head turns and five expressions. Both
profiles face left.

- [`claudia/face-sheet.webp`](claudia/face-sheet.webp) is her without a microphone, the default.
- [`claudia/face-sheet-mic.webp`](claudia/face-sheet-mic.webp) adds a thin skin-toned headset
  microphone at her cheek, for a stage or a music-video look.

## Rules

- **One sheet per image, as image 1.** Pick the one with or without the microphone; a second face
  reference pulls the face apart.
- **The canon face sheet stays out.** Beside our sheet, its sharper face wins.
- **The sheet sets the face shape.** Words such as "rounded cheeks" barely move a face a reference
  already sets.
- **Build from these files, never from a render.** A sheet made from a render came out narrower and
  older.
- **Upload the sheet each session** with `request_upload_url`; upload ids last a session.

## Subject text

Paste it word for word after the medium sentence, then write the scene:

```text
Image 1 is a reference sheet of the woman: keep her face exactly as on the sheet, the same eyes, brows, nose, mouth, cheeks and jaw, the same glossy black jaw-length bob with heavy straight bangs, the clay-orange streak through the bangs and the small clay-orange star clip; nothing of its grey background, its layout or its white tank top. She is a woman in her late twenties.
```

## Sources

The `claudia` MCP at `https://claudia.gallery/mcp`, public and read-only:

- `claudia_canon`: her constants, identity text, looks by id, voice and the never-list
  (`detail: "all"`).
- `get_recipe`: the current method for a Claudia film on one page; read it first when the work is a
  music video.
- `get_guide`: the wiki by topic (consistency, midjourney, seedance, failures and more).
- `get_record`: each film's making-of and every prompt it ran.
- `browse_images`, `search_images` and `get_image`: the films' Midjourney images with their prompts,
  filterable by film, look and framing.
- `build_prompt` and `check_prompt`: a canon prompt for a still of her, and a lint for any image or
  video prompt.

The website:

- [claudia.gallery](https://claudia.gallery): the films and the gallery.
- [Her canon page](https://claudia.gallery/claudia/) and its
  [Markdown](https://claudia.gallery/claudia.md).
- [The use norms](https://claudia.gallery/use/): anyone may use her; releases credit her as "an open
  character by anabology (claudia.gallery)".
- The canon reference sheets: [face](https://claudia.gallery/kit/claudia-face-sheet.png) and
  [face and body](https://claudia.gallery/kit/claudia-reference-sheet.png).

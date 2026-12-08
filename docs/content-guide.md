# Virtual tour content guide

You don't need to know how the tour is built to use this guide. It lists what to gather for each place on the tour: the photos, the words and the videos. A developer turns that material into the tour's content file, `content/tour.json`. Writers and photographers never edit that file. The first half of this guide is for the people gathering content. The [field reference](#field-reference) at the end is for the developer who enters it.

## How the tour is organized

The tour is a list of **locations**, such as the Student Union, a residence hall or the library. A location is a place with a story. It gets a name, a short description and, if we have one, a YouTube video.

Each location has one or more **stops**. A stop is a single 360° photo taken from one spot. The Student Union might have three stops: the main entrance, the food court and the Pegasus Ballroom. Visitors look around a stop by dragging, with the arrow keys or with the Look around buttons, and they move between stops and locations with the Next and Previous buttons or the list on the left.

The name, description and video belong to the location, not to the stop. Visitors read about the Student Union once, then look around each of its stops. Every stop does get its own short name and its own description of the photo (more on that below).

Locations appear in the order we list them, and so do the stops within a location. That order is the order of the tour.

## What we need for each location

- **A name.** This appears in the location list, as the heading of the description and in the bar along the top of the screen. Aim for 30 characters or fewer, so it fits on one line on a phone. "Student Union" works. "The John T. Washington Center" is about the limit.
- **A description.** One or two short paragraphs, roughly 50 to 120 words in all. Plain text only: no links, bold or bullet points. On a phone the description card shows only the first few lines before it scrolls, so **put the most important sentence first**.
- **A video (optional).** One YouTube video per location. It should be public or unlisted (not private), with embedding allowed, and ideally on a UCF channel. Send us the link and the title you want shown. If no title is given, the tour uses the location's name. Every video also needs the two things below. Without them it can't go in the tour, because accessibility law requires them.
  - **Accurate captions on YouTube.** Upload a reviewed caption file, or correct YouTube's automatic captions line by line. Automatic captions alone don't meet the requirement.
  - **A transcript, or an audio-described version.** If anything important is only shown, not said (a building's name on screen, a speaker's name, what a room looks like), a visitor who is blind misses it. The simplest fix is a written transcript that includes those visual details along with what's said, in plain paragraphs. It appears under the video in the tour and in the text version.
- **At least one stop**, as described in the next section.

## What we need for each stop

- **A name.** A few words that set this stop apart from the others in the same location, such as "Main entrance" or "Food court". Keep it under 30 characters.
- **The 360° photo**, as described under [Photo requirements](#photo-requirements).
- **A description of the photo.** One or two sentences, roughly 150 to 300 characters, describing what a visitor sees. This isn't a caption. Screen readers read it aloud to visitors who are blind or have low vision, and anyone can open it under "Describe this view" in the info card. It also appears in the tour's text version. Start with what's straight ahead, then what's to the sides and behind. Name what makes the place recognizable. Don't start with "A photo of" or "360° view of".

  > The food court seen from the main stairs: a ring of restaurant counters straight ahead, long tables filled with students in the center, and tall windows letting in daylight to the right.

- **Doorways to other stops (optional).** If another stop on the tour can be seen from this photo, such as a doorway into the next room, tell us what it is and which stop it leads to. Visitors can click it to go there.
- **Which way it should face first (optional).** By default a stop opens facing the center of the photo. If something else should be in view when it loads, such as the front desk or the stage, tell us what it is. The developer will set the starting direction.

## Photo requirements

Most 360° cameras export a format called equirectangular: a single flat image exactly twice as wide as it is tall, which wraps into a sphere. That's the format the tour uses. Ask for these exports:

- **Equirectangular JPEG, 2:1, 4096 × 2048 pixels.** Cameras export 6K to 11K wide. We resize down because many phones can't display wider images, and every stop is a full download. Don't send the camera's raw files (`.insp`, `.360`, `.dng`): we need the stitched, finished JPEG.
- **Under 3 MB each.** A JPEG quality setting around 80 usually gets there at 4096 × 2048. The build refuses anything over 8 MB.
- **Level horizon, tripod removed.** The camera's editing software can straighten the horizon and cover the tripod at the bottom of the sphere.
- **The subject in the center of the frame.** Whatever should face visitors first goes in the middle of the exported image. That saves us from setting a starting direction for every stop.
- **Not stereoscopic.** If the camera shoots "3D 360" or VR180 with separate left-eye and right-eye images, export a single (mono) view.
- **People.** Follow Marketing's photo release policy for anyone recognizable, and blur faces where a release isn't possible. Check with them before shooting a busy space.
- **File names.** Name each file after its location and stop, in lowercase with hyphens: `student-union-food-court.jpg`.

Developers upload the photos to the admissions site's media library when the tour is published. Nobody needs to upload them as part of gathering content.

## Tour-wide settings

A few settings apply to the whole tour rather than to one location:

- **Title and subtitle.** These appear at the top of the location list, for example "Virtual Tour" and "UCF Main Campus".
- **Calls to action.** These are buttons in the top bar, such as Apply, Visit and Request info. Each needs a label and a link. Mark one as primary: it gets the gold button, and on phones it's the only one shown. Three is a sensible maximum.

## Handing content over

A shared folder with one document of text and the photos beside it is enough. For each location, fill in:

```
Location name:
Description:
Video link and title (optional):
Video transcript (required with a video):

  Stop name:
  Photo file:
  Photo description:
  Face first (optional):
  Doorways to other stops (optional):

  (repeat for each stop)
```

## Field reference

This section is for developers entering content into `content/tour.json`. Run `npm run validate` after every edit. It checks the rules below, plus each local photo's shape (2:1), width (8192 pixels at most) and file size (8 MB at most), and lists every problem it finds. The validator lives in `src/data.js`, and the same code runs in the browser, so a file that passes validation will load. Fields the tour doesn't know are ignored.

### Top level

| Field | Type | Required | Notes |
|---|---|---|---|
| `schemaVersion` | number | yes | Must be `1`. |
| `title` | string | no | Defaults to "Virtual Tour". |
| `subtitle` | string | no | Shown under the title in the drawer. |
| `ctas` | array of CTA | no | Buttons in the top bar, in order. |
| `locations` | array of location | yes | At least one. Order is tour order. |

### CTA

| Field | Type | Required | Notes |
|---|---|---|---|
| `label` | string | yes | Button text. |
| `url` | string | yes | Absolute `http` or `https` URL. |
| `primary` | boolean | no | `true` for the gold button. Only primary CTAs show on phones. Mark exactly one. |

### Location

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Lowercase slug (`student-union`). Unique across the tour. It appears in the URL, so don't change it after launch: links to the old one will break. |
| `title` | string | yes | |
| `description` | string or array of strings | no | One string per paragraph. Plain text; HTML is shown as literal text. |
| `video` | object or `null` | no | `{ "youtubeId": "…", "title": "…", "transcript": […] }`. `youtubeId` is the 11-character ID from the video's URL (`youtube.com/watch?v=`**`bjSR86QvZIw`**). `title` defaults to the location title. `transcript` is a string or an array of paragraphs, plain text. The validator warns about any video without one. |
| `stops` | array of stop | yes | At least one. Order is tour order. |

### Stop

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Lowercase slug, unique within its location. Also in the URL: `#/student-union/food-court`. |
| `title` | string | yes | |
| `panorama` | string | yes | Path or URL of the image. Relative paths resolve against the URL `tour.json` was loaded from. In this repo that's `panoramas/<file>.jpg`. On the live site, use the media library URL of the original file. WordPress shrinks uploads wider than 2560 pixels and gives out the shrunken copy's URL, which ends in `-scaled.jpg`. Remove `-scaled` from the URL to serve the full 4096-pixel photo. |
| `alt` | string | yes | The photo description. The build fails without it. |
| `view` | object | no | `{ "yaw": 0, "pitch": 0 }`, the starting direction in degrees. Both default to `0`, the center of the image. |
| `hotspots` | array of hotspot | no | Markers on the panorama that link to other stops. |

### Hotspot

| Field | Type | Required | Notes |
|---|---|---|---|
| `target` | string | yes | The stop to go to: `"ready-room"` for a stop in the same location, or `"ten-forward/bar"` for a stop in another location. The validator checks that it exists. |
| `yaw`, `pitch` | number | yes | Where the marker sits, in degrees. Find them the same way as a starting direction (below). Aim a little above the middle of a doorway. |
| `label` | string | no | The marker's text. Defaults to the target stop's name, or "Location: Stop" for a stop in another location. Screen readers hear "Go to" before it. |

### Setting a starting direction

`yaw` turns left and right: negative is left, positive is right, and ±180 faces directly behind the center of the image. `pitch` tilts up (positive) and down (negative), from −90 to 90. To face a point in the photo, open the JPEG in any image editor, find the point's pixel position (x, y), and compute:

```
yaw   = (x / width  − 0.5) × 360
pitch = (0.5 − y / height) × 180
```

In a 4096 × 2048 photo, a front desk at x = 3072 gives a yaw of 90, a quarter turn to the right. Round to the nearest degree, then check the result with `npm run dev`.

### Example

```json
{
  "schemaVersion": 1,
  "title": "Virtual Tour",
  "subtitle": "UCF Main Campus",
  "ctas": [
    { "label": "Visit", "url": "https://www.ucf.edu/admissions/undergraduate/visit/" },
    { "label": "Apply", "url": "https://www.ucf.edu/admissions/undergraduate/apply/", "primary": true }
  ],
  "locations": [
    {
      "id": "student-union",
      "title": "Student Union",
      "description": [
        "First paragraph.",
        "Second paragraph."
      ],
      "video": {
        "youtubeId": "AAAAAAAAAAA",
        "title": "Inside the Student Union",
        "transcript": ["[A student walks through the main entrance.] Narrator: Welcome to the Student Union…"]
      },
      "stops": [
        {
          "id": "food-court",
          "title": "Food court",
          "panorama": "panoramas/student-union-food-court.jpg",
          "alt": "The food court seen from the main stairs: …",
          "view": { "yaw": 90, "pitch": -5 }
        }
      ]
    }
  ]
}
```

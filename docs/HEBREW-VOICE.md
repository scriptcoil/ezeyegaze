# Hebrew voices (girl and boy)

Most browsers and phones have no Hebrew text-to-speech voice. EzEyeGaze therefore carries two of its own, and uses them
automatically for Hebrew text when the device has no Hebrew voice. Choose one yourself in **Settings → Voice** (and for the
spoken feedback voice in **Access**).

| Voice | How it is made |
|---|---|
| Hebrew voice: girl | Piper voice "noa" ([thewh1teagle/piper-he-noa](https://huggingface.co/thewh1teagle/piper-he-noa), CC BY 4.0) as it is |
| Hebrew voice: boy | the same voice, lower: its sound is played back at 84% speed and spoken 16% faster to keep the pace, which lowers the pitch and the vocal-tract size together |

Both need about 100 MB the first time (21 MB for the letters-to-sound model [renikud](https://huggingface.co/renikud/renikud), CC BY 4.0, plus 77 MB for the voice).
They come from Hugging Face the first time a Hebrew voice speaks, stay in the browser's Cache Storage, and work offline after that. All speech is
made on the device; no text is sent anywhere. With "data saver" on, the automatic use is skipped, but a voice you chose yourself is still used.

How it works (`tts/he-tts.js`): text is split into sentences → renikud turns Hebrew letters into IPA sounds and marks the stress → the Piper (VITS) model turns
the sounds into audio. Both run on [onnxruntime-web](vendor/ort/NOTICE.md), one thread, no GPU. A short sentence takes about a second on a laptop.

Speed in Settings changes how fast the Hebrew voices speak. Pitch in Settings does not apply to them.

## Why not a real male voice?

The open Hebrew male voices (Phonikud "Shaul/Michael", notmax123 "male") expect vowel-marked text from a 300 MB model, and their licence is non-commercial.
Feeding them the 21 MB model's output was tried and gives mumbling (a speech-recognition check could not understand it), so the boy is the girl voice, lowered.
A recording-based male voice with a light front end would replace it with only a change in `MODELS` in `tts/he-tts.js`.

## Quality check

Both voices were synthesised and run through a speech-recogniser (Whisper small). It returned the full sentence word for word for the girl, and for the boy
all words of three of four test sentences. Single short words ("אמא") are the weak spot. Nobody has listened to them on a phone yet.

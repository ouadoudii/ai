# Visual guest check-in

The optional Today action on the picture-first guest screen is available in
Arabic and English. Guests can answer by selection, independently skip any
question, and come back the same day to edit their responses. No profile,
recording, camera, upload, AI request or external service is needed.

- Sleep belongs to the night that ended on the selected (current local) day.
  Sleep duration is an optional exact choice, never a guessed range midpoint.
  The wake-feeling choice can be used alone and is not sleep duration.
- Energy asks about the current later phase only, using the same time boundaries
  as the established app. Earlier afternoon energy is shown as historical when
  answering in the evening. Midday/afternoon and evening are different slots.
- Optional hunger and fullness are attached only to a pictured meal the guest
  actually selects from today's journal, including a personal photo. Neither a
  neutral/unlisted entry nor yesterday’s meal is offered. This does not create a
  meal, guess a location, or convert qualitative fullness to a numeric measure.
- Visual records update in place per local day and phase, with timestamps per
  explicitly answered field. Existing manual and voice records remain intact:
  current answers are resolved per field, and an old voice value is eligible
  only if it was explicit. Removing a visual answer can reveal an earlier
  recorded answer, but does not delete that earlier record. The paired
  sleep/energy reader still counts at most one pair for a day. Only visual
  fields with their own valid positive timestamp count; generic progress does
  not increase when a newer visual answer corrects the same day/phase/field.
- A session crossing midnight, or crossing the later-phase boundary with a
  pending energy selection, must be opened again, so it cannot file an answer
  against the wrong date/phase. Empty forms and cancelled drafts create no
  records. Saves use the existing device-local journal and check-in stores.

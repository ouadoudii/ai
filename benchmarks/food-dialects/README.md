# Rhythm food and dialect benchmark (v1)

500 versioned, synthetic, author-labeled transcript cases. **Not human- or native-speaker-validated gold** and not evidence of how often Rhythm succeeds for real users. No audio, production journal, account details, personal identifiers, or copied user examples. Two independent authoring passes wrote the examples and their expected annotations before scoring. Neither used extractor results to label the cases. The checked-in JSON partitions are the editable source of truth.

| Slice | Count |
|---|---:|
| Moroccan Darija | 84 |
| Egyptian Arabic | 83 |
| Gulf/Saudi Arabic | 83 |
| Levantine Arabic | 84 |
| MSA | 83 |
| Arabizi and mixed script | 83 |

The coverage matrix includes extraction, explicit quantity, correction, negation, confidence/abstention and integrity in every slice. A meal may have multiple time slots. Expected quantities are annotated only when the input states them; household units are not converted into metric weights. A definite logged food stays high confidence when only its optional quantity, flavor or subtype is unknown; leave that attribute missing. Uncertainty about consumption or a distinct additional food is low confidence. Retain definite items but do not invent optional items or portions. Exclusions describe items not to record anywhere in that case. Original text, spelling, punctuation and mixed-script text are left as authored.

## Run locally (no keys, network, or paid services)

```sh
npm run --silent benchmark:food-dialects > /tmp/rhythm-food-dialects-v1.json
```

This tests only `extractMealItemsDeterministic`, not commercial model providers, speech recognition, all routes, or end-user accuracy. The local adapter decodes returned words, not the input or reference quantities. A bare number counts pieces only for a small fixed set of discrete foods; other bare numbers retain a generic count and are not inferred to be a container or weight. It cannot emit calibrated confidence or represent more than one meal slot, and it does not guess absent features. The JSON report includes fixture digest, sample count, evaluator, and exact numerator/denominator for the overall, dialect, scenario, and dialect × scenario slices. `rate: null` means unmeasured, not zero or a pass. Provider quality is not claimed.

- **Food precision/recall:** normalized food strings, matched one-to-one across the case; repeated guesses do not earn extra credit. No fuzzy synonym matching.
- **Precise slot and food:** all expected and returned foods must match in their exact slots, with no omissions/additions.
- **Explicit quantities:** expected slot, food, numeric value and unit must match; a missing quantity is not a successful one. Quantity-claim precision counts unsupported emitted quantities against the evaluator.
- **Exclusions and intent:** measure the absence of explicitly rejected/replaced foods against the given reference. Also measure correct capture vs no-capture and the abstention subset separately, so an empty extractor cannot appear strong on corrections/negations.
- **Confidence:** categorical agreement only for rows where a real output exposes a category. Optional confidence is not inferred from food presence, or counted as a calibrated probability. Uncertainty annotation never grants consent to auto-write a journal record.
- **Integrity:** multi-slot/duplicate checks plus a separate raw-input echo metric when exposed by the evaluated path. On the local baseline, input preservation counts only nonempty returned `mealContext` values against the original transcript. No-food cases without an echo are unmeasured; this is not proof of UI, API transport or storage preservation. Browser integration checks those separate boundaries on representative cases.

## Score an already-created offline snapshot

Pass an evaluator's own, already-generated predictions: `npm run --silent benchmark:food-dialects -- --predictions snapshot.json`. It does not call the evaluator or transmit anything. Snapshot format (illustrative row, not a complete submission):

```json
{
  "version": "rhythm-food-dialects-v1",
  "fixtureSha256": "<digest from baseline output>",
  "evaluator": "model-adapter-version",
  "predictions": [
    { "id": "moroccan-001", "slots": [], "confidence": "abstain", "inputPreserved": true }
  ]
}
```

Include one unique prediction per fixture ID, including failures/abstentions as empty `slots`. Slots take `{slot,foods:[{food,quantity?:{value,unit}}]}`; `confidence` and `inputPreserved` should be omitted when not observed. To compare runs, retain the dataset digest and adapter version, freeze any label changes, document any excluded/failed provider run, and do not reuse expected output as input or train on the evaluation fixtures. Do not use actual user transcripts without explicit consent, deletion/revocation procedures and privacy review; no collection is needed for this benchmark.

Validation is exercised in the unit suite. Representative Desktop and emulated Android browser tests feed fixed synthetic transcripts at the microphone/ASR boundary, run the real local voice-check-in HTTP handler with no remote model keys, and verify visible Arabic + what got saved. Those are integration cases, not actual microphone or ASR benchmarks. Future expansion to 2,000 requires human review for dialect, magnitude and ambiguity plus a held-out evaluation split; frozen original IDs and digest make comparisons auditable.

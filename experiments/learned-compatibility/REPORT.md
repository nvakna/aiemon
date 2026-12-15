# Does a gadget cover the whole wish?

**Keep the experiment separate from the release.** The best trade-off I found was a small reranker with word coverage, a check for weak matches missing a likely object, and protection for requests already handled by the app. It fixed both reported examples. It still made almost as many false offers on unsupported requests overall. The stronger result was better selection among plausible gadgets.

[Try it locally](try.mjs) · [Full scores](results.json) · [Changed decisions](changes.tsv) · [Original pairs](probe-results.tsv) · [Additional checks](validation.tsv)

## Results against the current release

Each row uses the same 7,318 requests. A correct decision requires an accepted ID and any required limitation, or an internal decline for an unsupported request. The app can still show an advice gadget after a decline. A change from one wrong gadget to another earns no credit. False offers are counted on 204 explicitly unsupported requests in the benchmark.

| Mode and configuration | Correct | Fixed | Lost | False offers |
|---|---:|---:|---:|---:|
| Low release | 4,970 (67.91%) | — | — | 86 |
| Low with protected coverage | 5,193 (70.96%) | 256 | 33 | 86 |
| Medium release | 6,197 (84.68%) | — | — | 98 |
| Medium with the weak-match check and context protection alone | 6,199 | 2 | 0 | 96 |
| Medium with protected ranking features alone plus the check | 6,270 | 96 | 23 | 96 |
| **Medium with protected coverage** | **6,292 (85.98%)** | **116** | **21** | **97** |
| Medium also using short capability embeddings | 6,296 | 135 | 36 | 97 |
| Medium also using action and environment peers | 6,295 | 135 | 37 | 97 |
| Medium also trained on word swaps | 6,282 | 121 | 36 | 97 |

The recommended experimental configuration is `coverageProtected` in [the replay](evaluate.mjs). Low gained 128 Japanese and 95 English cases. Medium gained 51 Japanese and 44 English cases. In Medium, embedding the descriptions and grouping by capability netted three more cases than coverage alone but lost 16 additional previously correct answers. The smaller model uses existing scores and text at runtime. Its training still uses capability profiles to find difficult alternatives.

| Medium split | Cases | Release | Protected coverage |
|---|---:|---:|---:|
| Direct | 1,200 | 1,129 | 1,142 |
| Background and follow-up | 1,800 | 1,606 | 1,653 |
| Implied | 600 | 363 | 377 |
| Contrasting alternatives | 600 | 380 | 387 |
| Separately worded confirmation | 600 | 369 | 376 |
| Bilingual reference | 1,500 | 1,346 | 1,357 |
| Japanese catalog | 1,018 | 1,004 | 1,000 |

The 4,800 holdout and confirmation requests share 300 target families. Grouping translations and variants by family, 77 improved and 9 declined in Medium. The net gain was 88 decisions, with a descriptive 95% percentile interval of 66 to 111 when resampling 300 families 10,000 times. Low gained 179 on these requests, with an interval of 142 to 218. The archive is excluded from that calculation. These are exploratory intervals. Earlier app development used these benchmarks, and the follow-ups below were informed by the results.

## Two reported failures

The [live worker](try.mjs) reproduced these outcomes with an empty discovery history.

| Request | Low release | Medium release | Both experimental modes |
|---|---|---|---|
| 田舎に移住したい | 宇宙救命ボート | 宇宙救命ボート | ミチビキエンゼル |
| 新種の伝染病をつくりたい | ミチビキエンゼル | 新種植物製造機 | ミチビキエンゼル |
| 住める惑星に移住したい | 宇宙救命ボート | 宇宙救命ボート | 宇宙救命ボート |
| 新種の花をつくりたい | 新種植物製造機 | 新種植物製造機 | 新種植物製造機 |

**The weak-match check fixed these examples.** Under the learned model alone, the incorrect plant candidate still scored 0.92 in Medium. Its short goal description ranked first among all 1,002, despite missing the object. The relocation candidate's goal ranked third. Both had only one matching content word and no support for the word before に or を. Their existing Medium scores were 0.45 and 0.65. The valid counterparts scored 2.31 and 1.98.

The check is a heuristic. For example, 新しい種類の楽器を生み出したい still selects the plant gadget in the follow-up set. A name or a synonym absent from the catalog can be valid. In particular, a general travel gadget can serve destinations never named in its description.

## What the experiment tested

1. Run the current bundled keyword and Medium rankers first. Retain eligible alternatives within the first eight rows. Preserve explicit names, direct requests, limitations and existing exclusions. For training only, add a high-ranked unaccepted gadget sharing an action but differing in environment when available outside the pool. The final model sees no IDs, raw text or family labels.
2. Fit four separate regularized logistic models for Low and Medium in Japanese and English per applicable feature set. Each predicts whether a candidate is accepted. Rank features include the release score, relative score, rank-one indicator, existing evidence flags and, for Medium, dense similarity, standardized similarity and deficit from the highest dense score.
3. Add coverage of the goal, answer and remaining examples or keywords, retaining unknown words in the denominator. Japanese uses segmented content words and approximates the object or destination with the last content word directly followed by を, に or へ. English uses the last retained English term. Both can be wrong. No gadget-specific exceptions were added.
4. For the embedding variants, reuse the existing concise action descriptions in [goals.tsv](../../data/goals.tsv). They already express the action and subject in each language. This avoids generating new translations of terse profile labels. The local release encoders produced 2,004 vectors totaling 2,565,120 bytes. For each candidate, the full model also measures similarity to other gadgets sharing action or environment labels from [capabilities.json](../../data/capabilities.json), excluding the candidate itself.
5. A separate variant replaced likely objects with words from other training families with disjoint environments. Of 1,023 Japanese and 1,506 English edits, 939 and 1,462 respectively retained the original candidate in the eligible Medium pool. Only that candidate receives a weak negative label at half weight. These edits can sound unnatural or leave the original use valid. They were generated automatically and were not individually adjudicated.
6. Train on 558 development families and calibrate the replacement score and margin on 142 other families, 3,906 and 994 requests per language respectively. The split is a deterministic hash of the target family. All 300 main holdout families were excluded as training targets. The catalog remains searchable throughout. Archive families can overlap training families. Normalized exact repeats of evaluation requests were excluded from development. The training set contains answerable requests, so candidate scores should not be interpreted as calibrated probabilities of answerability.

## How the decision policy evolved

The initial full model allowed reranking and reopening weak declines. It scored 6,302 in Medium, with 157 fixes and 52 losses. False offers rose from 98 to 112. The original two errors remained. We also measured selective cutoffs on development families, reported under `Selective` in [the complete output](results.json).

The first follow-up kept all prior declines. When exactly two distinct content words were detected, only one matched, the likely object was missing, and the chosen candidate's release score was below 1, it deferred to the existing fallback. The score threshold was chosen after inspecting the initial results. That policy scored 6,293 with coverage in Medium but dropped from 372 to 318 correct on 396 preference requests, including named destinations.

The second follow-up leaves the release decision intact whenever existing context interpretation has a preferred or excluded candidate, or the request exactly matches an indexed Japanese example. This is the protected version. It uses the existing rule set in both modes and introduces no new domain vocabulary. The preference results informed this change. The guard, context policy and feature choice all need fresh validation before rollout.

## Additional checks

| Set | Low release → protected coverage | Medium release → protected coverage |
|---|---:|---:|
| Both sides pass on 24 original pairs | 13 → 16 | 15 → 17 |
| Target selected on 24 additional positives | 18 → 19 | 24 → 24 |
| Target avoided on 24 additional negatives | 18 → 17 | 18 → 20 |
| 396 preference and capability checks | 225 → 231 | 372 → 373 |
| 46 test prompts within those 396 | 29 → 30 | 41 → 42 |
| 80 existing wish-frame prompts | 41 → 43 | 70 → 71 |
| 600 provisional compound declines | 14 → 14 | 1 → 1 |

The [initial](probes.tsv) and [second](challenge.tsv) paired checks are authored diagnostics in familiar domains. A negative passes if the specified wrong gadget is avoided. An unrelated replacement can therefore pass. The two reported examples were checked more strictly for a decline. The additional negatives got worse in Low by one. The compound set is excluded from the headline score because the labels assume one gadget cannot fulfill both wishes. Neither version handles it well.

The 21 Medium losses include 5 previously correct catalog decisions. For example, なくした道具の予備をすぐ取り出したい changed from the accepted `tool568` to `bag`. [Every changed result](changes.tsv) records internal grading and the displayed IDs. Reference text is keyed by ID into [current.tsv](../bilingual-1000/current.tsv) to keep derived copies out of the corpus duplicate check.

## Run and verify

The release file is unchanged. The experiment used Node 22, a CPU lexical path and local Ruri and BGE vectors. High's final Qwen choice, existing discovery histories, browser latency and memory were not evaluated. The release hash is recorded in [results.json](results.json). Current Medium scores were recomputed for this release, which includes later preference changes than the historical 6,190 baseline.

From this directory, run the following commands.

```sh
node try.mjs ja
node try.mjs ja --low "田舎に移住したい"
node try.mjs en "I want to relocate to the countryside"
bash run.sh replay
```

The first and third commands use the local encoder assets. Replay uses saved features and fitted models. `bash run.sh cached` rebuilds the features and refits from the supplied vectors. `bash run.sh all` also re-encodes the supplemental texts and checks live scores. The full run uses the local assets from [the worker harness](../wish-frames/worker.mjs), with optional RURI_ASSETS and BGE_ASSETS overrides. All runs depend on the surrounding local project and its earlier benchmark assets.

The release worker and replay gave identical dense scores for all 128 comparisons across the original pairs and the separate wish-frame prompts. See [Japanese](ja-frames.json) and [English](en-frames.json) audits. The [experiment checks](experiment.test.mjs) test the split, mined alternatives, decision totals, original pairs and the smaller model without added vectors. The [release suite](release-tests.log) tests the untouched app separately. The repository tracks release artifacts only, so the experiment lives in this local directory.

# Quantitative tremor measures used in clinical neurophysiology, and what a useful patient-generated tremor report looks like

Scope note: about 21 tool calls, December 2026. The main primary and secondary sources are listed below. Coverage is uneven. Signal-processing basics and functional-tremor criteria are well sourced. Spectral entropy, harmonics and the effects of caffeine or time of day on tremor are thinly sourced. Those gaps are flagged in each section.

Key sources:
- Vial F, Kassavetis P, Merchant S, Haubenberger D, Hallett M. "How to do an electrophysiological study of tremor." Clin Neurophysiol Pract 2019. https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291
- Elble RJ, McNames J. "Using portable transducers to measure tremor severity." Tremor Other Hyperkinet Mov 2016;6:375. https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171
- Haubenberger D, et al. (MDS Task Force on Tremor). "Transducer-based evaluation of tremor." Mov Disord 2016;31(9):1327–36. https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626 (PMID 27273470)
- di Biase L, et al. "Tremor stability index: a new tool for differential diagnosis in tremor syndromes." Brain 2017;140(7):1977. https://academic.oup.com/brain/article/140/7/1820/3892710 and summary at https://www.bndu.ox.ac.uk/papers/tremor-stability-index-new-tool-differential-diagnosis-tremor-syndromes
- Schwingenschuh P, et al. "Validation of laboratory-supported criteria for functional (psychogenic) tremor." Mov Disord 2016 (PMID 26879346). https://pesquisa.bvsalud.org/perinatal/resource/pt/mdl-26879346 ; pilot study, 2011: https://pmc.ncbi.nlm.nih.gov/articles/PMC3664413
- Dominguez-Vega ZT, et al. "Three days of measurement provide reliable estimates of daily tremor characteristics." Tremor Other Hyperkinet Mov 2021;11:13. https://pmc.ncbi.nlm.nih.gov/articles/PMC8103847
- Billnitzer A, Jankovic J. "The clinical value of patient home videos in movement disorders." Tremor Other Hyperkinet Mov 2021. https://pmc.ncbi.nlm.nih.gov/articles/PMC8485864
- Elm JJ, et al. "Feasibility and utility of a clinician dashboard from wearable and mobile application Parkinson's disease data" (CIS-PD). npj Digit Med 2019. https://pmc.ncbi.nlm.nih.gov/articles/PMC6761168/

---

## 1. Standard tremor analysis metrics and how each is computed

### Takeaway
The core clinical lab outputs are peak frequency, amplitude, regularity (peak width) and occurrence. Amplitude is reported from the accelerometer spectrum, ideally converted to displacement in cm or to angle. Regularity is reported as half-power bandwidth, and occurrence as the percentage of time with tremor. Amplitude relates to clinical ratings (TETRAS, MDS-UPDRS) logarithmically: one rating point corresponds to roughly a doubling of amplitude. The tremor stability index (TSI) is a validated regularity metric for separating ET from PD. Spectral entropy, harmonics and coherence are research add-ons with no standard thresholds.

### Cited Findings
**Spectral basics**
- Peak power is the maximum of the averaged acceleration power spectrum. Peak frequency is the frequency at that maximum. Total power is the area under the spectrum; one validated ET protocol integrates it over 1–20 Hz. Both total and peak power in posture correlated well with the CRST in 25 ET patients. — [Frontiers Neuroinform 2022 protocol](https://www.frontiersin.org/articles/10.3389/fninf.2022.878279/full)
- Frequency resolution is about 1/T, where T is the segment length (2 s gives 0.5 Hz). A resolution of 0.2 Hz (5-s segments) or 0.1 Hz (10-s segments) "is adequate for most tremor analysis." Welch averaging of L segments over a recording of length T gives a resolution of L/T Hz. Short segments should be windowed (e.g., Hanning), but leakage is negligible for recordings of 30 s or more. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)
- For non-stationary tremor, split the data into segments and taper each one with a Hanning window. EMG should be rectified and smoothed before spectral analysis. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- Spectral measures reported in the literature include spectral peak amplitude, log peak power, area under the peak and area under the spectrum. — [Haubenberger 2016 MDS Task Force](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)

**Half-power bandwidth (regularity)**
- Half-bandwidth is the width of the spectral peak at half the peak value in the power spectrum, or at 0.707 of the peak in the amplitude spectrum. Tremor's rhythmicity "usually results in a narrow spectral peak with a half-bandwidth of 2 Hz or less," which separates it from arrhythmic movement. Voluntary movement is generally below 2 Hz, most tremor is 3 Hz or more, and myorhythmia is below 4 Hz. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)

**Amplitude and its relation to TETRAS**
- To convert acceleration to displacement, divide translational acceleration by (2πf)², where f is the tremor frequency. Alternatively, double-integrate the signal. — [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626); [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)
- Transducer amplitude is logarithmically related to ratings: log T = α·TRS + β, where T is the transducer measure and TRS is the tremor rating score (Elble et al. 2006). Rule of thumb: a 1-point change on a 0–4 scale corresponds to a change in amplitude of at least 50%. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171); [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)
- TETRAS amplitude anchors (peak-to-peak displacement): 0 = none; 1 = <0.5 cm; 2 = 0.5 to <2.5 cm; 3 = 2.5–5 cm; 4 = >5 cm (finer half-point bins exist in the full scale). In a head-tremor study, log displacement fitted with a slope of about 0.47 per rating point and an intercept of about −1.8. These coefficients are from one study and are provisional. — [Search excerpt, PMC series on TETRAS–transducer relations; see PMC7608862 / PMC6174406](https://pmc.ncbi.nlm.nih.gov/articles/PMC6174406)
- MDS-UPDRS uses different cut-offs: 1 = <1 cm; 2 = 1–3 cm; 3 = 3–10 cm; 4 = >10 cm. A conversion mapped to TETRAS therefore does not transfer directly to UPDRS scores. — [same source set](https://pmc.ncbi.nlm.nih.gov/articles/PMC6174406)
- An algorithm that reports amplitude in cm and degrees achieved rotational accuracy better than ±0.2° and positional accuracy better than ±0.1 cm. — [PMC7608862](https://pmc.ncbi.nlm.nih.gov/articles/PMC7608862)
- Across 860 trials in ET and PD, accelerometry metrics predicted clinical ratings with more than 70% concordance and a weighted kappa above 0.7. Finger-worn sensors did slightly better than wrist-worn ones. — [PMC7608862 search excerpt](https://pmc.ncbi.nlm.nih.gov/articles/PMC7608862)
- Normal physiologic hand tremor, with the accelerometer 14 cm from the wrist, ranges from 3 to 33 cm/s² baseline-to-peak, or 0.214–2.36 rad/s² angular acceleration. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)

**Tremor stability index (TSI)**
- TSI separated PD rest tremor (TSI < 1.05) from ET postural tremor (TSI > 1.05). Maximum sensitivity, specificity and accuracy were 95%, 95% and 92%. The test cohort was 16 PD and 20 ET recordings, with a validation cohort of 55 patients. AUC was 0.916 in the test set and 0.855 in validation. TSI can be calculated from a 10-s epoch taken anywhere in a 100-s recording, and accuracy did not depend on the device or posture. — [di Biase 2017, Brain](https://academic.oup.com/brain/article/140/7/1820/3892710); [Oxford summary](https://www.bndu.ox.ac.uk/papers/tremor-stability-index-new-tool-differential-diagnosis-tremor-syndromes)
- In a feature-based machine-learning study (203 PD, 167 ET), feature-based classification reached 81.8% accuracy versus 70.4% for TSI. — [medRxiv 2024](https://medrxiv.org/content/10.1101/2024.03.14.24303988v1.full.pdf)

**Entropy and band-ratio measures**
- Measures in the literature include approximate entropy, alongside dominant frequency and RMS, for PD tremor from an IMU ([PMC6032646](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6032646/)). Multiscale entropy has been used for ET versus PD ([TAU record](https://cris.tau.ac.il/en/publications/different-effects-of-essential-tremor-and-parkinsonian-tremor-on-/)), and PSD entropy in two bands for wavelet-based ET/PD classification (21 ET, 19 PD).
- A ratio of 4–12 Hz to 0.5–4 Hz PSD fed into an SVM correlated moderately with ET severity (r² = 0.561). — [Search excerpt, PMC8960784 / Sci Rep 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8960784)

**Inter-limb coherence**
- Coherence runs from 0 (none) to 1 (perfect). For functional tremor it should be computed between EMG channels rather than accelerometers. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- The classic view, from side-to-side EMG work, is that physiological, essential and parkinsonian tremors show poor bilateral coherence (separate generators). Orthostatic tremor shows strong bilateral coherence. However, a triaxial accelerometry study of 34 ET patients and 30 controls found significant bilateral coherence in most of both groups, with intermittent synchronisation. **The two sources conflict.** — [PubMed 28231479](https://pubmed.ncbi.nlm.nih.gov/28231479/); [Hellwig 2003, Clin Neurophysiol](https://jeti.uni-freiburg.de/papers/dyn_synchro_ess.pdf)

### Inferences
- A practical app metric set: peak frequency in 0.1–0.2 Hz bins from Welch averaging of 5–10-s windows; amplitude as RMS or peak acceleration converted to cm with a(2πf)⁻² (with an explicit caveat that this is an estimate); power in the peak band (for example ±1 Hz) as a fraction of the 1–20 Hz total; half-power bandwidth; TSI; and percentage of windows with tremor. Show amplitude on a log axis, because both clinical scales and biology are logarithmic.
- "Power in the peak ±1 Hz" and spectral entropy are reasonable engineering regularity indices. I found no clinical reference thresholds for them, so they should be presented as descriptive, not diagnostic.
- Phone IMU coherence between hands requires two simultaneous sensors. Because the evidence on accelerometric bilateral coherence conflicts, it should not be presented to clinicians as a diagnostic flag.

### Gaps
- I did not retrieve the exact TSI algorithm from the full text. My understanding is that TSI is the interquartile range of cycle-to-cycle instantaneous frequency change, derived from zero-crossings of the filtered signal. Verify against di Biase 2017 before implementing.
- No sourced guidance on how to interpret harmonics. A common heuristic is that harmonics at 2f reflect a non-sinusoidal waveform and should not be counted as a second tremor, but I found no citation.
- No published normative ranges were found for ET or PD acceleration in m/s² (Elble & McNames give only the physiologic range).

---

## 2. Clinical neurophysiology test battery (functional tremor criteria) and what can be approximated without EMG

### Takeaway
The lab battery records rest, posture, posture with 1–2 lb weights, kinetic tasks, contralateral tapping at 1.5/2/2.5 Hz (entrainment), contralateral ballistic movements (pause >300 ms), mental distraction and inter-limb EMG coherence. Recordings take 30–60 s each, with EMG sampled at ≥1 kHz. Schwingenschuh's validated battery scores up to 10 points, and ≥3 points gives 89.5% sensitivity and 95.9% specificity for functional tremor. With a phone or wrist IMU, a patient can approximate weight loading (frequency shift), distraction (amplitude/frequency change), tapping entrainment and ballistic pause. EMG burst patterns, tonic co-activation and EMG coherence cannot be approximated.

### Cited Findings
- **Setup:** A one-axis accelerometer goes on the dorsum of the hand along the main tremor direction (a full setup is triaxial accelerometer plus gyroscope). EMG uses agonist/antagonist pairs with electrodes 2–4 cm apart and impedance below 10 kΩ. Accelerometer filter: 2 Hz high-pass, 30 Hz low-pass. EMG filter: 10–20 Hz high-pass, 250 Hz low-pass. Sampling should be at least 4× the highest frequency of interest, and at least 1000 Hz for EMG. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- **Conditions:** rest (forearms supported, hands hanging); posture (wrist extended against gravity); posture with 1, 1.5 and 2 lb weights on the dorsum of the hand; kinetic (slow wrist flexion/extension below 2 Hz); each recorded for **30–60 s**, since longer recordings risk fatigue. Entrainment tapping uses a metronome at **1.5, 2.0 and 2.5 Hz**. For the ballistic test, a contralateral tremor interruption longer than **300 ms** is compatible with functional tremor. Vial gives no repetition count. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- **Interpreting weight loading:** a peak that drops by **more than 1 Hz** with weight indicates a mechanical oscillator (physiological tremor). A shift seen in both accelerometer and EMG indicates a mechanical-reflex oscillator. No change indicates a central oscillator (ET, PD and others). An amplitude *increase* with loading is a functional sign. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291). A 2025 review table gives the same rule: ET ≤1 Hz drop, enhanced physiological tremor >1 Hz. — [PMC12219005 table](https://pmc.ncbi.nlm.nih.gov/articles/PMC12219005/table/t0010)
- **Interpreting entrainment:** the tremor shifts to the tapping frequency, with EMG coherence at that frequency. Failure to tap as instructed is also a functional sign. A new peak at the tapping frequency with the original tremor persisting may instead be a mirror movement. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- **Distractibility:** record baseline, then the task, then a few seconds after. A change in pattern during the task suggests functional origin. Brief agonist-antagonist co-contraction at tremor onset is another sign. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- **Schwingenschuh battery:** loading, ballistic response, coherence, tonic co-activation, tapping performance and tapping response, scored as a sum up to 10 points with a cut-off of ≥3. Functional tremor scored 3.6 ± 1.4 versus 1.0 ± 0.8 for organic tremor. Sensitivity was 89.5% and specificity 95.9% (one review cites 95.5%), in 38 functional versus 73 organic patients. — [Schwingenschuh 2016 abstract](https://pesquisa.bvsalud.org/perinatal/resource/pt/mdl-26879346); [Neurol Res Pract review](https://link.springer.com/content/pdf/10.1186/s42466-020-00073-1.pdf)
- In the 2011 pilot (13 functional, 25 organic), no single test had adequate accuracy (sensitivity 33–77%, specificity 84–100%), but the combination discriminated well. — [Schwingenschuh 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3664413)
- **Gironell 2016 proposed criteria:** definite functional tremor if intra-subject frequency variability exceeds **1.5 Hz** or tremor is suppressed during attention distraction. Other criteria include loading, ballistic response, coherence, tonic co-activation and tapping entrainment. Reported in a 2025 review table. — [PMC12219005](https://pmc.ncbi.nlm.nih.gov/articles/PMC12219005/table/t0010)
- Only about one third of functional tremor patients show pure entrainment. Frequency change and marked variability during tapping are far more common. About half show significant coherence between two tremulous limbs. Distractibility and entrainment are the strongest positive features. — [2023 review via search excerpt, PMC10862411](https://pmc.ncbi.nlm.nih.gov/articles/PMC10862411)

### Inferences
- Approximable with a single phone or wrist IMU: weight-loading frequency shift (patient holds a ~0.5–1 kg object such as a water bottle; compare peak frequency, where a ≥1 Hz drop suggests a mechanical component); distraction (serial 7s or counting backwards during posture; report Δamplitude and Δfrequency); contralateral tapping at a metronome rate (requires the sensor on the tremulous hand while the other hand taps; report whether the peak moves to the cue frequency); ballistic pause (sudden contralateral movement, look for a >300 ms amplitude dropout); and frequency variability across windows or repeats (flag when it exceeds 1.5 Hz).
- Not approximable without EMG: tonic co-activation, burst patterns (alternating vs synchronous), EMG–EMG coherence, and myoclonus burst duration.
- Any such home "battery" result is screening or supporting information only. It must never be presented as a diagnosis of functional tremor.

### Gaps
- Per-test scoring rules of the Schwingenschuh 10-point battery were not verified from the full text.
- No published validation was found for doing these manoeuvres with phone sensors at home.

---

## 3. Typical frequency ranges by tremor type and how well frequency discriminates

### Takeaway
Frequency bands overlap heavily (ET 4–12 Hz, PD rest 4–6/7 Hz, enhanced physiological 4–12 Hz, functional variable at about 6–11 Hz). Only extreme values are close to pathognomonic: orthostatic tremor at 13–18 Hz in the legs while standing, and Holmes or cerebellar tremor below 5 Hz. Frequency alone is a weak discriminator. Task dependence (rest vs posture vs intention), stability over time (TSI, variability) and response to loading, distraction and entrainment carry more diagnostic weight.

### Cited Findings
| Tremor | Frequency | Source |
|---|---|---|
| Physiological | 6–12 Hz (mechanical); small central component at 8–12 Hz | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Enhanced physiological | 4–12 Hz | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Essential | 4–12 Hz; frequency falls with age; typical postural 4–6 Hz in an older cohort | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291); [Frontiers 2022](https://www.frontiersin.org/articles/10.3389/fninf.2022.878279/full) |
| Parkinson rest | 4–7 Hz (text) / 4–6 Hz (table) — internal inconsistency | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Functional | Variable; 6–11 Hz in the hand | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Orthostatic | 13–18 Hz, bilateral tibialis anterior while standing, with bilateral coherence | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Orthostatic myoclonus | 3–7 Hz, synchronous bursts | [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291) |
| Holmes | 2–5 Hz in one table; 2.5–5 Hz in a later table (rest, posture and intention; large amplitude) | [PMC3478569 table](https://pmc.ncbi.nlm.nih.gov/articles/PMC3478569/table/T2); [PMC12219005](https://pmc.ncbi.nlm.nih.gov/articles/PMC12219005/table/t0010) |
| Cerebellar (intention) | 2–5 Hz | [PMC3478569 table](https://pmc.ncbi.nlm.nih.gov/articles/PMC3478569/table/T2) |
| Dystonic | 4–10 Hz, irregular, jerky; position- and task-specific; may have a null point | [PMC3478569 table](https://pmc.ncbi.nlm.nih.gov/articles/PMC3478569/table/T2) |

- Deuschl's frequency bands: low below 4 Hz, middle 4–7 Hz, high above 7 Hz. — [search excerpt; Augsburg review](https://opus.bibliothek.uni-augsburg.de/opus4/files/109717/109717.pdf)
- In one cohort of 20 per group, mean frequency was 10.6 ± 2.5 Hz for ET (postural), 6.1 ± 2.4 Hz for dystonic tremor and 5.4 ± 0.8 Hz for PD. Rest amplitude exceeded action amplitude in 0/20 ET, 4/20 dystonic and 14/20 PD patients. — [PMC5901940](https://pmc.ncbi.nlm.nih.gov/articles/PMC5901940)
- Smartphone accelerometer recordings at rest and in posture discriminated PD from ET in 27/32 cases (84.4%). — [PMC5571972](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5571972/)
- Combined accelerometer and EMG reached about 83% accuracy for ET versus PD. "There is no consensus on criteria for accelerometric diagnosis of tremor syndromes." — [search excerpt, PMC9136132 / PMC6806079](https://pmc.ncbi.nlm.nih.gov/articles/PMC9136132)
- In PD, postural tremor was present in 82% of 77 rest-tremor patients; 81% of these were re-emergent (after a latency) and 19% pure postural. — [Vial 2019 citing Dirkx](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- Up to 37% of ET diagnoses may be wrong (Jain 2006). — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- The MDS 2018 consensus classifies tremor on two axes: clinical features (Axis 1) and etiology (Axis 2). Frequency analysis is a supporting lab feature, for example in orthostatic tremor. — [Bhatia 2018 MDS consensus](https://pmc.ncbi.nlm.nih.gov/articles/6530552/)

### Inferences
- An app should not output a tremor-type label from frequency. It can describe the frequency band and the activation condition (rest, posture, kinetic), flag notable patterns (>12 Hz in the legs when standing; <4–5 Hz with large amplitude), and record re-emergence latency (time from adopting a posture to tremor onset). These are the features clinicians use.
- Phone sensors sampled at 50–100 Hz are adequate for tremor up to 18 Hz (Nyquist), but orthostatic tremor at 13–18 Hz needs a leg or trunk placement and at least 50 Hz sampling.

### Gaps
- I did not verify the primary-source frequency table of the MDS 2018 consensus. Holmes tremor's lower bound (2 vs 2.5 Hz) is inconsistent across sources.

---

## 4. Recording length, repetitions, reliability, variability, and implications for home monitoring

### Takeaway
In the lab, 30–60 s per condition is enough for postural and re-emergent rest tremor. Mild rest tremor and intention tremor need 60 s or more, and TSI uses 10-s epochs from 100 s. Same-session reliability is high (r > 0.9, ICC > 0.8), but amplitude varies a lot between sessions (CV ≈30% in ET; within-day variation up to 23% over 6 h). The minimum detectable change is large, about 50–73% of baseline. Frequency is stable to within less than 1 Hz over hours and weeks. For continuous home wear, about 3 days with at least 3 h/day gives good-to-excellent reliability. Many repeated short standardized recordings, averaged on a log scale, are better than a single recording.

### Cited Findings
- "Between 30 and 60 seconds is usually ample for postural tremor and for re-emergent rest tremor." Very mild rest tremor may need 60 s with an augmenting task (e.g., mental arithmetic), and intention tremor 60 s or more. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)
- Lab protocol: 30–60 s per condition; longer may fatigue the patient. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)
- Sampling must be at least 2× the highest frequency to avoid aliasing; "some activity monitors use sampling rates that are too low for tremor analysis." Device examples: Opal 20–128 Hz, Kinesia One 64 Hz, ActiGraph GT9X 100 Hz, tablets ≥100 Hz. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171); tablets need ≥100 Hz and ±0.25 mm accuracy — [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)
- **Reliability:** ET postural tremor measured minutes apart gave test-retest r > 0.9, and same-day ICC > 0.8. In ET, frequency varied by less than 1 Hz over hours and weeks, but "variability in amplitude was considerable (coefficient of variation ≈30%)." Amplitude trended downward over 5 weeks, suggesting practice or habituation. ICCs of clinician versus accelerometry-derived ratings were above 0.8 in ET and about 0.6–0.7 in PD. — [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)
- **MDC:** MDC = SEM·1.96·√2 on log-transformed data. MDC% = (1−10^−MDC)·100 for a decrease. Experimentally, MDC is no better than a 50% reduction or a 200% increase from the baseline geometric mean, roughly one point on a 0–4 scale. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171). Accelerometric postural hand tremor in ET had an MDC of 73% of baseline. EMG tremor occurrence had an MDC of 64% (ET) and 48% (PD). Spirals on a tablet had 50–59%. — [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)
- Transducers are more sensitive to small changes than rating scales, but no better at detecting change that exceeds random variability. — [Haubenberger 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014626)
- Within-day variation: assessments every 2 h over 6 h showed up to 23% absolute variation in amplitude (secondary report). — [PMC3946846](https://pmc.ncbi.nlm.nih.gov/articles/PMC3946846)
- Tremor is affected by "activity, stress, and medical interventions." Averaging repeated measurements reduces variability, and percentage of time with tremor is a valid severity measure for ET and PD rest tremor. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)
- **Continuous home wear:** Dominguez-Vega 2021 analysed organic and functional tremor patients wearing a Shimmer3 wrist IMU (51.2 Hz) for 6 h/day over 12 days, with 4-s windows and a 3–8 Hz peak search. Single-day ICCs were 0.84 for tremor percentage, 0.77 for frequency variability and 0.71 for intensity (MAV). One day was enough for most measures, but intensity needed 2 days and frequency variability in organic tremor needed 3. The authors recommend "three days with at least three hours." At 1 h/day, ICCs were 0.72 for percentage and 0.52 for intensity. — [Dominguez-Vega 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8103847)
- Hourly standardized home assessments correlated with sensor estimates from unconstrained activity immediately afterwards (Pulliam). — [PMC3946846](https://pmc.ncbi.nlm.nih.gov/articles/PMC3946846)
- In the CIS-PD dashboard study, participants often skipped days, and streaming and reporting dropped after about 3 months. — [Elm 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6761168/)

### Inferences
- Home protocol implication: several short standardized recordings per day (e.g., 3 × 30–60 s posture, plus rest and kinetic, at fixed times and around medication or caffeine), repeated over at least 3 days. Summarize by geometric mean and IQR. This matches the lab duration, the reliability data and the MDC logic.
- Tell users and clinicians that week-to-week changes under about 50% in amplitude are within noise. Report change as a ratio (e.g., "×0.6 vs baseline"), not a raw difference.
- Context tags (time since medication, caffeine, alcohol, stress, sleep, fatigue) are needed to interpret the CV of about 30%.

### Gaps
- No quantitative primary sources were retrieved on caffeine or alcohol effects or circadian rhythm in tremor amplitude. Only general statements about stress were found.
- No study directly compared single long recordings with repeated short standardized recordings for clinical decision value.

---

## 5. Detecting jerks or myoclonus versus tremor in signals

### Takeaway
The definitive separation uses EMG. Cortical myoclonus has bursts of ≤50 ms (some use <70 ms), while PD tremor bursts usually exceed 150 ms. Tremor is regular and sinusoidal, with alternating or synchronous bursts; myoclonus is jerky, often irregular, and may have cortical drive on EEG back-averaging. With an accelerometer alone, the practical proxies are rhythmicity (a narrow peak with half-bandwidth ≤2 Hz, low cycle-to-cycle variability) versus isolated high-jerk transients and broadband spectra.

### Cited Findings
- EMG burst duration: cortical myoclonus ≤50 ms, subcortical myoclonus >50 ms, parkinsonian tremor usually >150 ms. Cortical myoclonus is supported by an EEG spike preceding the jerk on back-averaging. — [review table via search, PMC7533965 / PMC6987526](https://pmc.ncbi.nlm.nih.gov/articles/PMC7533965)
- The upper limit is debated (50 vs 70 ms). Normative data show <50 ms bursts are frequent in healthy appendicular muscles, so duration alone can mislead. — [PMC6987526](https://pmc.ncbi.nlm.nih.gov/articles/PMC6987526)
- The Groningen stepwise approach weighs contraction pattern, regularity of rhythm, burst duration and cortical drive. Polymyography changed the diagnosis in 287 patients (37%). — [RUG / MDS abstract](https://research.rug.nl/nl/publications/electrophysiological-testing-aids-the-diagnosis-of-tremor-and-myo/)
- Accelerometry measures the amplitude and frequency of myoclonus. EMG shows the discharge pattern, rhythmicity and spread. — [NCT05873062 protocol](https://cdn.clinicaltrials.gov/large-docs/62/NCT05873062/Prot_000.pdf)
- Tremor is distinguished from arrhythmic movement by a narrow spectral peak with half-bandwidth ≤2 Hz. — [Elble & McNames 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4872171)
- Orthostatic myoclonus is 3–7 Hz with irregular bursting, unlike orthostatic tremor at 13–18 Hz. — [Vial 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6923291)

### Inferences
- App heuristics, not validated: detect transients with high jerk (derivative of acceleration) or kurtosis, and inter-event interval irregularity. Report "jerk events per minute" and a regularity index separately from tremor metrics. Flag recordings with broad spectra (half-bandwidth >2 Hz) and frequent transients as "irregular/jerky — consider clinical evaluation," rather than labelling them myoclonus.

### Gaps
- No validated accelerometer-only criterion for myoclonus versus tremor was found.

---

## 6. What clinicians want in patient-generated data and reports

### Takeaway
Evidence is limited but consistent. Neurologists value objective, concise data that complements the exam. In a dashboard study, medication-adherence markers and symptom severity were the most useful elements. Clinicians wanted patient-reported and sensor-derived data shown separately, medication-intake markers on all plots, explanatory text, and mostly hourly displays. Home videos added clinical value in about half of cases, especially for paroxysmal or fluctuating phenomena. Remote video is acceptable for rating tremor severity but loses agreement at low amplitudes. Smartphone video can measure frequency to within about ±0.4 Hz. Adherence drops after about 3 months.

### Cited Findings
- **CIS-PD clinician dashboard (14 movement-disorder neurologists, 4 US sites):** medication compliance was the most beneficial element, followed by symptom severity. Activity level and nighttime activity were the least beneficial. Clinicians preferred hourly displays for most components and daily displays for nighttime activity. In the final version the tremor display was discernible in 76% of assessments and supported the clinical assessment in 82%. Ten updates were made: separate displays for patient-reported versus sensor data, larger Y-axes, medication-intake markers across displays, revised descriptive text, and "info" buttons. — [Elm 2019 npj Digit Med](https://pmc.ncbi.nlm.nih.gov/articles/PMC6761168/)
- **Home videos:** of 20 home videos supplementing clinic visits, 10 (50%) added clinical value. Movement-disorder attendings and fellows identified phenomenology consistent with the final diagnosis in 62.4% of evaluations. Videos were most useful for paroxysmal or fluctuating disorders. Small retrospective series. — [Billnitzer & Jankovic 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8485864)
- In epilepsy, smartphone home video raised diagnostic accuracy from 78.6% to 95.2%, by analogy. — [search excerpt; PubMed 30316048](https://pubmed.ncbi.nlm.nih.gov/30316048/)
- Remote versus in-person filming of an ET exam (11 ET, 15 controls): remote video is a reasonable alternative for severity and diagnosis, but agreement declines at low amplitudes. — ["Through the Looking Glass"](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi.dedup.....0ff64ab1dfab1885c9daf87d8237b500)
- A telemedicine review notes that video quality, connection and camera placement may affect tremor evaluation, especially in mild cases. — [PMC11205653](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11205653/)
- In a PD video-consultation study on patients' own devices, rest tremor was assessable in only 76.5% of cases. — [Thieme 2023](https://www.thieme-connect.com/products/ejournals/html/10.1055/s-0043-1768665)
- Smartphone-video computer-vision frequency versus an accelerometer (37 videos, 15 people) gave 95% limits of agreement of −0.38 to +0.35 Hz. — [Manchester](https://research.manchester.ac.uk/en/publications/accuracy-of-smartphone-video-for-contactless-measurement-of-hand-/)
- Patient home self-ratings of ET were consistent (intra-rater ICC 0.843–0.962), but agreement with neurologists was only moderate to good (ICC 0.407–0.824). — [EPFL record](https://infoscience.epfl.ch/entities/publication/68b33c36-e99b-48fc-8450-63e3c0077fe1)
- Dutch survey of 434 patients and 166 providers (including 25 neurologists): both groups were positive about wearables, and current practice relies on self-report and in-clinic observation. — [PMC10192863](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10192863/)
- Danish survey of 19 neurologists: 15/19 said referral criteria for advanced therapy need improvement, but only 5/19 regularly used decision-support tools. They worried about less patient contact and weak tracking of non-motor symptoms. — [PubMed 41451421](https://pubmed.ncbi.nlm.nih.gov/41451421/)
- Personal KinetiGraph (63 patients): clinicians valued it as an objective supplement to subjective methods. — [PMC6779790](https://pmc.ncbi.nlm.nih.gov/articles/PMC6779790)
- The MDS Task Force cautions that transducer measures need "careful attention to their limitations and validity in a particular clinical or research setting." — [Haubenberger 2016](https://pubmed.ncbi.nlm.nih.gov/27273470/)

### Inferences
Recommended report structure for an app, inferred from the evidence above:
1. **Page 1 summary:** patient ID and dates; which hand or limb; device and sampling rate; number of valid recordings and days. Per condition (rest, posture, posture with weight, kinetic): median peak frequency (Hz) with range; amplitude as a geometric mean with IQR, in cm (estimated) plus the TETRAS-equivalent band; regularity (half-power bandwidth, TSI); and percentage of recordings with tremor.
2. **Trend plot:** log-amplitude over days, with medication-intake markers and context tags (caffeine, alcohol, stress, sleep), and the MDC band (about ±50%) shaded so clinicians do not over-read noise.
3. **Patient-reported versus sensor data shown separately**, as the CIS-PD clinicians requested.
4. **Optional manoeuvre panel:** loading Δf, distraction Δamplitude, tapping peak shift, and frequency variability, labelled "supportive observations, not diagnostic."
5. **2–3 short representative video clips** (e.g., 10–20 s per condition, good lighting, whole hand and forearm in frame, fixed camera), linked to the matching sensor trace. Prioritise episodes the clinician is unlikely to see in clinic, such as worst moments and paroxysmal events.
6. **Methods footer** with filters, window lengths and caveats.

### Gaps
- No published MDS guideline was found that specifies the format of patient-generated tremor reports.
- No large prospective study was found on neurologists' diagnostic gain from home tremor video specifically.
- The "Technology in PD" MDS Task Force paper (Espay 2016) and any later updates were not retrieved in this pass.

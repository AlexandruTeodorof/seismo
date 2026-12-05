# Measuring hand tremor with phone and smartwatch motion sensors, and the browser (PWA) APIs that expose them

Scope note: about 20 tool calls were used. Primary sources are PMC/Nature papers, the W3C spec, MDN, and Chromium/WebKit trackers. Some browser-rate figures come only from secondary sources (developer notes, bug threads), and they are flagged where that is the case.

## 1. Which phone sensors are relevant (accelerometer, gyroscope, magnetometer vs LiDAR/ToF depth)

### Takeaway
Tremor measurement uses the inertial sensors (the 3-axis accelerometer, plus the gyroscope for rotation). The magnetometer is irrelevant for tremor. LiDAR/ToF/TrueDepth are depth cameras, not motion sensors. They are present only on some devices and are not exposed to web pages.

### Cited Findings
- The web exposes motion data as `acceleration`, `accelerationIncludingGravity`, `rotationRate` (from the gyroscope) and `interval` on DeviceMotionEvent. DeviceOrientationEvent gives `alpha/beta/gamma`, and only its `absolute` variant also needs the magnetometer permission — [W3C Device Orientation and Motion, CRD 18 Nov 2026](https://www.w3.org/TR/orientation-event/)
- The Generic Sensor family (Chromium) includes Accelerometer, LinearAccelerationSensor, GravitySensor, Gyroscope, Magnetometer, and Absolute/RelativeOrientationSensor — [MDN Accelerometer](https://developer.mozilla.org/en-US/docs/Web/API/Accelerometer)
- Accelerometer-only phones exist in practice. In van Brummelen 2020 the authors note that "a gyroscope would add value for quantifying rotational tremor movement" — [van Brummelen et al. 2020, PMC7137336](https://pmc.ncbi.nlm.nih.gov/articles/PMC7137336/)
- Kostikis et al. (2014) used both the accelerometer and the gyroscope of a glove-mounted iPhone, and the metrics correlated with UPDRS hand tremor at r > 0.7 — [Kuosmanen et al. 2020 JMIR mHealth (reviews Kostikis)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7728543/)
- WebXR depth sensing is available only on Quest browsers and on Android Chrome with ARCore depth, not on iOS Safari. iOS Safari does not implement WebXR at all (secondary source) — [NewsNix WebXR depth tutorial](https://newsnix.com/articles/webxr-depth-sensing-tutorial-ar-occlusion/); [threejsresources WebXR browsers 2026](https://threejsresources.com/webxr/browsers)

### Inferences
- In practice, essentially all smartphones have an accelerometer. A gyroscope is standard on mid/high-end phones but may be absent on some budget Android devices. The app should feature-detect `rotationRate` being null and fall back to accelerometer-only.
- LiDAR (iPhone/iPad Pro rear) and TrueDepth (front Face ID) are optical depth sensors. They are not inertial sensors and cannot be reached from a PWA. Neither WebXR on iOS nor getUserMedia exposes depth streams on iPhone.

### Gaps
- No authoritative 2025–2026 market-share figure was found for the share of phones with a gyroscope or LiDAR/ToF.
- No tremor studies using LiDAR/TrueDepth were found in this search pass. ARKit-based native-app research may exist, but it was not located.

## 2. Validation of phone/watch inertial tremor measurement vs lab accelerometers, EMG and clinical scales

### Takeaway
The evidence is consistent that tremor frequency from a phone or watch IMU matches lab accelerometers to within about 0.5–1.5 Hz minimum detectable change. Amplitude is not interchangeable with lab devices. Amplitude depends on placement, mass and device, and correlates only moderately (r² about 0.45–0.6, r about 0.6–0.86) with clinical scales.

### Cited Findings
- **van Brummelen 2020 (n = 20; 10 ET, 10 PD):** The study compared iPhone 7 (about 329 Hz), iPod Touch 5 (98 Hz), Nexus 6P (20 Hz), Apple Watch 2 (52 Hz), Huawei Watch (20 Hz) and MetaWear devices against a lab accelerometer (Biometrics ACL300 at 1000 Hz on the dorsum of the hand).
  - No consumer device differed from the lab accelerometer in peak frequency.
  - For amplitude, only the iPhone 7 and the MetaWear watch were comparable in ET.
  - Distal (hand-held) devices read higher amplitudes and wrist devices read lower ones.
  - Frequency MDC ranged from 0.7 Hz (MetaWear watch, rest) to 1.5 Hz (Apple Watch, extended arm). Intra-individual amplitude variability was about 54–58%.
  - The authors recommend the resting arm position because its variability is lower.
  - Source: [PMC7137336](https://pmc.ncbi.nlm.nih.gov/articles/PMC7137336/)
- **Standardized smartphone accelerometry (Frontiers 2022):** An iPhone 8 running the Medotemic "Medoclinic" app at 100 Hz was strapped to the dorsum of the hand (about 148 g load). It was compared with an LPMS-B2 IMU on the index finger.
  - Spectra were very similar. The peak-to-background ratio was 1.9 for the phone vs 2.4 for the finger sensor.
  - Correlation with Fahn-Tolosa-Marin: r² = 0.59 for ET (finger sensor 0.58) and r² = 0.45 for PD (finger sensor 0.62).
  - AUC for detecting tremor was 0.96–0.99 in ET and 0.89–0.92 in PD.
  - Protocol: two 1-minute postural positions (shoulder flexion 90° palm down; shoulder abduction 90° palm down). Analysis used 8-s windows with 50% overlap, IRASA, the median of the top 33% of windows, and a peak search between 3.5 and 10 Hz.
  - The authors caution that phone weight may alter frequency in peripheral tremors.
  - Source: [PMC9376601](https://pmc.ncbi.nlm.nih.gov/articles/PMC9376601/)
- **Earlier smartphone app vs lab accelerometer:** When tremor amplitude exceeded 1 mm, all frequency features correlated with the lab accelerometer at r > 0.88. This implies poor agreement for very small tremors — [search snippet referencing PMC5571972 / related work](https://pmc.ncbi.nlm.nih.gov/articles/PMC5571972)
- **PD vs ET differential diagnosis:** A study used the smartphone accelerometer to distinguish PD from ET — [PMC5571972](https://pmc.ncbi.nlm.nih.gov/articles/PMC5571972/). Its full statistics were not extracted.
- **Kostikis et al. 2014 (about 20–23 PD patients):** A glove-mounted smartphone (accelerometer and gyroscope) gave r > 0.7 (p < 0.01) against UPDRS hand tremor items — [Kuosmanen 2020 JMIR mHealth](https://mhealth.jmir.org/2020/11/e21543); [PubMed 25819808](https://pubmed.ncbi.nlm.nih.gov/25819808/)
- **Kuosmanen 2020:** This study measured tremor without a glove, using a gamified ball-balancing task in a phone app that logged the accelerometer and gyroscope in daily life. It defined a "tremor intensity parameter" (TIP) and tracked medication effect — [PMC7728543](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7728543/)
- **Wrist IMU vs TETRAS (IEEE JTEHM 2020):** Rotational and translational amplitudes correlated with the TETRAS performance score at r ≈ 0.59 and 0.58 — [doi 10.1109/JTEHM.2020.3032924](https://doi.org/10.1109/jtehm.2020.3032924)
- **Continuous ET monitoring:** Inertial metrics correlated with in-clinic TETRAS but not with hourly diaries or spirals (all r < 0.24) — [PMC9631851](https://pmc.ncbi.nlm.nih.gov/articles/PMC9631851/)
- **Apple Movement Disorder API (MM4PD):** Apple ran a 343-person PD study. The API gives per-minute tremor classes (none/slight/mild/moderate/strong/unknown) through always-on passive monitoring by the watch's motion coprocessor — [MedTech Dive](https://www.medtechdive.com/news/apple-watch-APPL-h2o-parkinsons-monitoring-FDA/637014/); [MobiHealthNews](https://www.mobihealthnews.com/news/apple-adds-movement-disorder-api-plus-speech-hearing-and-vision-tests-researchkit-framework)
  - A search summary claimed that the correlation with clinical tremor severity was weaker, with "p = 0.80". This looks garbled and should not be cited without checking the primary paper (Powers et al., Sci Transl Med 2021).
- **WATCH-PD (npj Parkinson's 2023):** The Movement Disorder API tremor fraction correlated with clinician-rated upper-extremity rest tremor amplitude (r = 0.86) and with self-reported tremor (r = 0.43). Tremor fraction was 15.9% in PD vs 0.6% in controls — [Nature npj PD s41531-023-00497-x](https://www.nature.com/articles/s41531-023-00497-x)
- **StrivePD (Rune Labs) and H2o Therapeutics:** Both are FDA 510(k)-cleared Apple Watch apps built on the Movement Disorder API (tremor and dyskinesia) — [STAT 2022](https://www.statnews.com/2022/06/13/apple-watch-parkinsons-rune-fda/); [MedTech Dive](https://www.medtechdive.com/news/apple-watch-APPL-h2o-parkinsons-monitoring-FDA/637014/)
- **Smartwatch sensor validation and ML resting-tremor rating:** See [PMC8124167](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8124167/), [PMC7794726](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7794726/) and [PMC12298112](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12298112/)
- **Camera comparator (relevant to a camera-first app):**
  - Smartphone video vs accelerometer: frequency limits of agreement were −0.38 to +0.35 Hz, and 36/37 videos were within 0.5 Hz — [Williams et al. 2021, PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/)
  - Computer-vision amplitude correlates with TETRAS but is less accurate than the gold standard, and its accuracy depends on magnitude — [Sci Rep 2025](https://www.nature.com/articles/s41598-025-97252-4)

### Inferences
- For frequency, the phone IMU and camera methods are both about as good as each other (±0.5 Hz class). The IMU's added value is (a) robustness to lighting, framing and occlusion, (b) rotational tremor via the gyroscope, (c) cross-validating the camera estimate, and (d) a second, independent amplitude proxy.
- IMU amplitude should be reported as acceleration RMS/peak in m/s² (or derived displacement with caveats), tied to a fixed placement and device. Treat it as within-person trend data, not as an absolute severity comparable across devices.

### Gaps
- No search results surfaced EMG-vs-phone comparisons.
- No peer-reviewed validation was found for phyphox-based tremor recording, "Lift Pulse" (Verily/Lift Labs), "iTrem", or mPower tremor-task accuracy. These names did not surface usable sources in this pass.
- A Zenodo dataset pairs a 200 Hz reference with a phone at about 61 Hz for physiological tremor (Bland-Altman). It is not peer-reviewed — [Zenodo 24525819](https://zenodo.org/records/24525819)

## 3. Effect of phone mass; how to hold or strap the phone

### Takeaway
A phone (about 150–230 g) is a significant inertial load on the hand. It measurably changes the spectrum of physiological and mechanical-reflex tremor, but has little effect on the central ET/PD tremor frequency. Strapping the phone to the dorsum of the hand (over the 3rd metacarpal) is the standard research placement. Hand-held recording adds grip co-contraction and gives higher, more variable amplitudes.

### Cited Findings
- **Healthy adults (n = 28):** A 169 g Samsung A20 (50 Hz) and a 5.7 g MetaMotionC (100 Hz) were both taped over the mid 3rd metacarpal (dorsum).
  - Postural tremor in the dominant hand, 5–12 Hz: peak frequency 8.31 Hz (phone) vs 7.06 Hz (light sensor), p = 0.007. Peak amplitude 82.3 vs 47.8, p < 0.001.
  - Resting tremor: amplitude was roughly doubled with the phone.
  - The authors advise always reporting device mass. They note that dorsal placement suits lab and home spot checks but not long-term monitoring.
  - Note: the direction of the frequency change here was not a simple decrease.
  - Source: [Sci Rep 2022, PMC9547012](https://pmc.ncbi.nlm.nih.gov/articles/PMC9547012/)
- **Mass loading as a diagnostic tool:** Weight loading lowers physiological (mechanical-resonance) tremor frequency in proportion to the load, but has little effect on ET or parkinsonian tremor. Frequency follows ω = √(K/I) — [PMC12804936](https://pmc.ncbi.nlm.nih.gov/articles/PMC12804936/)
- **Mass loading in ET:** Loading produces two peaks. One is central and frequency-invariant; the other is mechanical and drops in frequency — [Clin Neurophysiol 2009, inertial loading in ET](https://www.sciencedirect.com/science/article/abs/pii/S1388245709002831)
- Physiological tremor is largely explained by mechanical resonance — [Lakie 2015 J Physiol, PMC4594250](https://pmc.ncbi.nlm.nih.gov/articles/PMC4594250/)
- **Strapping in the 2022 Frontiers protocol:** The phone was strapped to the dorsum of the hand (about 148 g), with a caution about peripheral tremor — [PMC9376601](https://pmc.ncbi.nlm.nih.gov/articles/PMC9376601/)
- **Strapping in Kostikis:** The phone was mounted on a glove — [Kuosmanen 2020](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7728543/)
- **Placement effect:** Distal (hand-held or finger) placement gives higher amplitude than wrist placement — [PMC7137336](https://pmc.ncbi.nlm.nih.gov/articles/PMC7137336/)

### Inferences
- Recommended "phone mode" setup:
  - Strap the phone to the dorsum of the hand (elastic band, phone-arm-band, or a glove). If it must be held, use a standardized loose grip resting in the palm.
  - Use the forearm-supported rest posture and the arms-outstretched postural posture.
  - Record 30–60 s per task.
  - Store the phone model and mass.
  - Flag results as mass-loaded. This mass effect can even be used as a built-in loading test: compare the camera (unloaded) frequency with the phone-on-hand (loaded) frequency. A frequency shift suggests a mechanical/physiological component; an invariant frequency suggests central (ET/PD) tremor. This is an inference and has not been validated in an app.

### Gaps
- No study was found that quantified hand-held vs strapped phone in patients head-to-head.

## 4. Browser APIs: DeviceMotionEvent and Generic Sensor API (rates, permission, background, support)

### Takeaway
DeviceMotionEvent is the only cross-platform option. It works in iOS Safari (after a tap-gated permission prompt) and in Chrome Android (no prompt), at about 60 Hz. The Generic Sensor API (Accelerometer/Gyroscope) works only in Chromium browsers. All web motion events stop when the page is hidden or the screen is locked, so a PWA cannot do background or overnight recording.

### Cited Findings
- **W3C Device Orientation and Motion (Candidate Recommendation Draft, 18 Nov 2026):**
  - Secure context (HTTPS) only.
  - `requestPermission()` needs transient activation (a user gesture), and it rejects otherwise.
  - Events fire only while the document's visibility state is "visible" and the document is fully active.
  - The firing interval is implementation-defined, and `interval` is fixed per event.
  - No minimum rate is specified, and a maximum-frequency cap is still under discussion.
  - The spec mentions limiting reading precision (acceleration 0.1 m/s², rotation 0.1 deg/s) as a fingerprinting mitigation. This was extracted from a summary of the spec and should be verified in §6.3.3.
  - Source: [w3.org/TR/orientation-event](https://www.w3.org/TR/orientation-event/)
- **iOS (13+):** Calling `DeviceMotionEvent.requestPermission()` directly inside a click/touchend handler is required.
  - Any async hop (for example, a postMessage round-trip to a Worker) causes denial ([WebKit bug 221399 and related](https://bugs.webkit.org/show_bug.cgi?id=221399)).
  - On iOS 14 the method was missing in cross-origin iframes ([WebKit bugs](https://bugs.webkit.org/show_bug.cgi?id=203287)).
  - HTTPS is required.
  - Sources: [MDN requestPermission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static); [caniuse](https://caniuse.com/mdn-api_devicemotionevent_requestpermission_static)
- **Rates (secondary sources):**
  - iOS WebKit (Safari and all iOS browsers) uses a 1/60 s timer. Chrome Android uses a 60 Hz repeating timer. iOS may report `interval` in seconds (0.0167) rather than ms, which is unverified — [GitHub research note](https://github.com/EthanMeli/WiiWii/issues/580)
  - `interval` is typically about 16 ms (60 Hz) on most phones — [crawlex blog](https://blog.crawlex.net/blog/device-orientation-accelerometer-bot-detection/)
  - Chromium measured about 55 Hz on a Pixel/Pixel 2. Older bugs report 12 Hz (Pixel 1 XL) and 5 Hz (Galaxy S6) — [Chromium issue 40559566](https://issues.chromium.org/issues/40559566)
- **Generic Sensor API in Chromium:**
  - The sampling frequency is capped at 60 Hz "for security reasons" ([Chromium design doc](https://www.chromium.org/developers/design-documents/generic-sensor)), or 10 or 60 Hz depending on sensor type.
  - Readings are rounded per sensor type to reduce fingerprinting; magnetometer readings are not rounded.
  - Source: [Chromium generic_sensor README](https://chromium.googlesource.com/chromium/src/+/master/services/device/generic_sensor/README.md)
  - The proposed rounding for the accelerometer was 0.1 m/s² ([w3c/accelerometer#54](https://github.com/w3c/accelerometer/issues/54)). The exact constant Chrome ships was not confirmed.
- **Generic Sensor API support:** Marked experimental and "Limited availability", not Baseline. It is unsupported in the most widely used non-Chromium browsers (Safari and Firefox). It needs the `accelerometer` permission and is subject to Permissions Policy — [MDN Accelerometer](https://developer.mozilla.org/en-US/docs/Web/API/Accelerometer)
- **Older support:** DeviceMotionEvent.interval is supported on iOS Safari from 4.2 and Chrome Android from 31 — [caniuse](https://caniuse.com/mdn-api_devicemotionevent_interval)

### Inferences
- **60 Hz gives a Nyquist limit of 30 Hz.** That is adequate for pathological tremor (3–12 Hz) and for most physiological tremor (8–12 Hz). However, timestamps jitter, so the app should resample to a uniform grid using `event.timeStamp`, not `interval`.
- **Rounding to 0.1 m/s² would matter.** If Chrome or the spec rounds to that precision, the quantization step (0.1 m/s²) is comparable to mild or physiological tremor amplitudes, which are roughly 0.05–0.5 m/s² RMS. Small tremors could be lost or distorted. The gyroscope at 0.1 deg/s is far less affected.
  - This is the single most important technical risk to check empirically on target devices.
  - A native app (CoreMotion up to 100 Hz, Android SensorManager often 200–500 Hz, both unrounded) avoids it. The van Brummelen and Frontiers studies used native apps at 100–329 Hz.
- **Recommended PWA flow:**
  - Show a "Start sensor test" button that calls requestPermission synchronously on iOS.
  - Keep the screen awake with the Screen Wake Lock API.
  - Run a 30–60 s foreground recording with the phone strapped.
  - Use `accelerationIncludingGravity` plus `rotationRate`. Fall back if `acceleration` is null, which happens on some Android devices: [Chromium 41361729](https://issues.chromium.org/issues/41361729).
  - Log the actual achieved rate, and reject recordings below about 40 Hz.
- **Camera and motion sensors at the same time:** It is plausible to run camera capture and DeviceMotion together in one page for simultaneous cross-validation. The phone then has to be on the hand rather than filming it, so in practice the two would be sequential tasks.

### Gaps
- No primary WebKit source was found confirming the exact iOS rate (60 Hz vs 100 Hz) or the `interval` unit behavior in iOS 18/26.
- The exact Chromium rounding constants (`RoundSensorReading` in platform_sensor_util.cc) were not retrieved.
- Whether DeviceMotionEvent in Chrome is subject to the same rounding as Generic Sensor was not confirmed.

## 5. Smartwatches for long or overnight recordings, raw data export, and sleep tremor

### Takeaway
Long or overnight recording is not feasible from a web app. It requires a native watch app or a research wearable. Apple Watch offers background 50 Hz raw accelerometry (CMSensorRecorder) and per-minute tremor classes (Movement Disorder API). Research-grade wrist devices (GENEActiv, Axivity, ActiGraph) are the established route for raw overnight data.

### Cited Findings
- **CMSensorRecorder:** Provides 50 Hz historical accelerometer data recorded in the background. An app can request up to 36 hours of data, stored for up to 3 days — [WWDC17 Core Motion session 704](https://developer.apple.com/videos/play/wwdc2017/704/)
  - A third-party note says each recording session lasts up to 12 hours; this is unverified — [GitHub note](https://github.com/937447974/Blog/blob/master/IOS/App%20Services/Core%20Motion/CMSensorRecorder.md)
- **Access rules:** CMSensorRecorder data is available to your own app. SensorKit raw data needs an Apple-approved study and entitlement — [WeGuide 2026](https://www.weguide.health/blog/accelerometry-clinical-research)
- **Higher rates on Apple Watch:** Core Motion gives about 100 Hz deviceMotion. Higher rates come via the WWDC23 high-frequency motion API (unverified) — [Apple Dev Forums 796412](https://developer.apple.com/forums/thread/796412); [813136](https://developer.apple.com/forums/thread/813136)
- **Movement Disorder API:** Always-on passive monitoring with per-minute tremor and dyskinesia classes. It is used by FDA-cleared StrivePD and H2o — [MobiHealthNews](https://www.mobihealthnews.com/news/apple-adds-movement-disorder-api-plus-speech-hearing-and-vision-tests-researchkit-framework); [STAT](https://www.statnews.com/2022/06/13/apple-watch-parkinsons-rune-fda/)
- **WATCH-PD validation of passive tremor fraction:** r = 0.86 vs clinician rest-tremor amplitude — [npj PD 2023](https://www.nature.com/articles/s41531-023-00497-x)
- **Research wearables:**
  - GENEActiv wrist data at 50–100 Hz has been used for PD tremor and dyskinesia. A raw dataset is on Zenodo — [Sci Data 2021](https://www.nature.com/articles/s41597-021-00830-0)
  - GENEActiv at 100 Hz was used alongside hourly diaries — [PMC13066633](https://pmc.ncbi.nlm.nih.gov/articles/PMC13066633/)
- **Nocturnal movement in PD:** A 2025 systematic review found that actigraphy estimates sleep parameters reasonably well. ActiGraph was the most common device and Axivity was also used — [PMC13724711](https://pmc.ncbi.nlm.nih.gov/articles/PMC13724711)
  - Accelerometry has been used for disturbed nocturnal sleep in PD — [PMC5762674](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5762674/)
- **Validation caveat:** GENEActiv thresholds are not validated for wrist use in PD and need their own calibration — [Hadley thesis, Herts 2022](https://uhra.herts.ac.uk/id/eprint/16796/1/09200253%20HADLEY%20Rebecca%20thesis_final%20version_appendices%20Apr%202022.pdf)
- **Daytime smartwatch tremor scoring:** A CNN rated resting tremor from smartwatch data — [PMC7794726](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7794726/). Spectral algorithms are another approach — [PMC12298112](https://pmc.ncbi.nlm.nih.gov/articles/PMC12298112/)

### Inferences
- Tremor (especially rest tremor in PD) normally disappears during sleep. Overnight wrist data is therefore mainly useful for sleep quality, nocturnal akinesia, and sleep/wake-related tremor, not for "sleep tremor" per se.
- For a PWA, the realistic path is to import files exported from native or research tools: a watch app exporting CSV, phyphox exports, or GENEActiv/Axivity .bin/.cwa files. The PWA would not record overnight itself.

### Gaps
- No study was found that validates tremor detection during sleep from wrist raw data.
- Wear OS/Galaxy Watch raw export (Samsung Health Sensor SDK) was not researched in this pass.

## 6. Depth sensors (LiDAR, TrueDepth) from the web, and tremor research using them

### Takeaway
Depth sensors are effectively unusable from a web app on iPhone: there is no WebXR in Safari and no depth in getUserMedia. On Android, only ARCore-based WebXR depth (scene depth for occlusion) exists, and it is not hand tracking. A camera-first PWA should rely on RGB pose estimation (for example, MediaPipe) instead.

### Cited Findings
- iOS Safari does not implement WebXR, so depth sensing excludes every iPhone. Android Chrome exposes WebXR depth via ARCore, and Quest browsers expose hand-tracking joints. These are secondary sources — [NewsNix](https://newsnix.com/articles/webxr-depth-sensing-tutorial-ar-occlusion/); [testmuai WebXR 2026](https://www.testmuai.com/learning-hub/webxr-compatible-browsers/); [threejsresources](https://threejsresources.com/webxr/browsers)
- Smartphone-compatible RGB computer-vision frameworks correlate with TETRAS, but amplitude is less accurate than the gold standard — [Sci Rep 2025](https://www.nature.com/articles/s41598-025-97252-4)

### Inferences
- LiDAR (about 10 Hz depth on iPhone Pro via ARKit, from general knowledge, unverified here) would also be too slow for 4–12 Hz tremor. TrueDepth (front camera) runs at video rate, but only native ARKit/AVFoundation can reach it.

### Gaps
- No peer-reviewed tremor studies using iPhone LiDAR or TrueDepth were found in this pass. Kinect/depth-camera tremor studies exist in the older literature but were not retrieved.

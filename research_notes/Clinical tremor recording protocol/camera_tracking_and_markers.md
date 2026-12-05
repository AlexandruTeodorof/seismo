# Camera-based (smartphone/webcam) hand and finger tremor measurement: markerless pose estimation and markers

Scope: evidence on how accurate camera-only tremor measurement is, what recording conditions it needs, and whether stickers or fiducial markers help, written for a browser PWA that uses only the camera. Researched 2026-12-05. About 20 tool calls. Some full texts could not be fetched (the MDPI 2022 high-frame-rate study, KELVIN arXiv); facts from those come from search snippets and are marked as such.

## Q1. Validation of markerless hand tracking (MediaPipe, Apple Vision, DeepLabCut, others) against accelerometer, IMU or optical mocap

### Takeaway
For **dominant tremor frequency**, markerless video agrees with accelerometers, IMUs and motion capture within about 0.1 to 0.4 Hz, which is clinically good. Several studies in essential tremor and Parkinson's disease show this, but samples are small (n = 8 to 30 per validation). **Absolute amplitude** is much weaker. MediaPipe amplitude correlates well with clinical scores (rho 0.65 to 0.9) and with mocap rank order, but absolute errors are about 2.6 to 10 mm, relative error can reach 100%, and errors are systematic (they grow with amplitude). The MediaPipe z (depth) coordinate is unreliable and makes results worse.

### Cited Findings
**Friedrich et al. 2024, npj Digital Medicine (VIPER-Tremor style MediaPipe pipeline, essential tremor with DBS)**
- Sample: prospective n = 8 recorded simultaneously or sequentially with mocap, accelerometer and smartphone; retrospective n = 58 clinical videos (43 usable postural, 25 kinetic). Total of 66 ET patients with bilateral thalamic DBS. — [Friedrich et al., PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- Hardware: Samsung Galaxy S20, 1920×1080, 60 Hz, tripod, landscape, about 3 m. Retrospective videos were at least 25 Hz and as low as 320×238 px. References: SMART-DX mocap at 100 Hz with retroreflective markers on the index and middle fingertips; APDM Opal wrist accelerometer at 128 Hz. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- Postural frequency: accelerometer 5.7 ± 0.72 Hz, mocap 6.04 ± 0.65, MediaPipe 5.9 ± 0.58. MediaPipe mean error vs accelerometer −0.21 Hz (mocap −0.34 Hz). Correlation with accelerometer r = 0.40 (mocap r = 0.46). Equivalence (TOST) within ±0.5 Hz. Kinetic: MediaPipe error 0.06 Hz, rho = 0.37. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- Postural amplitude: MediaPipe vs mocap rho = 0.89. MediaPipe vs clinical FTM score rho > 0.86 (mocap 0.90). **Mean absolute error 10 mm (95% CI 5.65 to 14.4)**. Median precision 0.54 mm for MediaPipe vs 1.29 mm for mocap. Kinetic amplitude: MediaPipe vs mocap rho = 0.72, MAE −2.60 mm. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- Sensitivity to DBS on/off (effect size d): postural 1.00 for MediaPipe vs 0.94 for mocap. In the retrospective videos, postural amplitude vs score gave rho = 0.65 and kinetic gave 0.42. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- A tremor-specific DeepLabCut model (DLC-RCNN, more than 120k training frames) had median keypoint errors of 3.56 and 10.74 mm. Keypoint likelihood was 0.99 for postural but 0.22 for kinetic. Its frequency MAE was −0.69 Hz, worse than MediaPipe. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- Limitations: MediaPipe was less robust for kinetic tremor and complex hand configurations, and it has no proximal arm landmarks. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)

**Wolke et al. 2025, Scientific Reports (MediaPipe vs Apple Vision vs 12-camera mocap and IMU)**
- n = 20: 8 ET, 5 ET+, 5 PD, 1 functional, 1 physiological; 7 rest and 13 postural. Recorded on an iPhone 12 mini in **120 fps slow-motion, 1080p**, on a tripod 1.5 m away, frontal-upper view, 30 s trials. — [Wolke et al., PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- Frequency median absolute error: MediaPipe 0.1 Hz vs mocap and 0.15 Hz vs IMU. Apple Vision 0.05 Hz vs mocap and 0.1 Hz vs IMU. Peak detection **failed for the mildest case (TETRAS 0.5)**. Frequency accuracy got worse as amplitude got smaller. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- Amplitude median absolute error: MediaPipe normalized 2D coordinates 5 mm; Apple Vision 7 mm; MediaPipe normalized coordinates with z 10 mm; MediaPipe "world" coordinates 11 mm; MediaPipe world with z 25 mm. MediaPipe world had **a median relative error of 100%**. Errors correlated with true amplitude (Kendall tau 0.65 for MediaPipe norm), meaning the error is systematic. The authors conclude amplitude is **"not accurate enough for clinical use"**. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- In a Blender simulation, 6 Hz was recovered robustly. Accuracy was best with the camera **above and slightly to the side**, and dropped toward a frontal view. Adding the z axis degraded amplitude. Recommendation: use MediaPipe x/y only. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)

**VisionMD postural tremor (npj Parkinson's Disease 2025)**
- 5 controls and 11 PD patients with DBS (22 hand videos). iPhone 12, 60 fps, 1080p, tripod about 3 m away. YOLOv11 hand and fingertip model. Amplitude vs manual annotation ICC > 0.99. Frequency did not differ from manual (4.52 ± 0.32 Hz). Amplitude was 3.2 ± 1.2 mm with DBS on vs 7.6 ± 7.1 mm with DBS off (p = 0.03). Correlation with UPDRS tremor score rho = 0.83. **The reference was manual annotation, not sensors.** — [VisionMD, PMC12690146](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690146/)

**Netukova et al. 2026, Sensors (TremAn3, intensity centre-of-mass, not landmarks)**
- 30 patients with ET or dystonic head tremor. Logitech BRIO webcam at **30 fps, 1280×720**, about 2 m away. Reference: Xsens IMUs at 100 Hz. Hand peak-power-frequency ICC was 0.60 and 0.67 (MAE 0.54 and 0.76 Hz). Peak-power ICC was 0.70 and 0.77. Head frequency ICC was 0.08 (poor). Power is relative, not absolute. — [Netukova et al., PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)

**Other MediaPipe hand accuracy data (not tremor-specific)**
- Maggioni et al. 2025, Sensors: 15 healthy adults, 4 webcams triangulated, vs OptiTrack. MediaPipe marker reconstruction error was 4.3 ± 2.3 mm. MCP landmarks were off by about 5–8 mm and fingertips (PIP/IP/TIP) by about 2–5 mm. Joint-angle RMSE was 10.9° ± 7.8°. **MediaPipe's depth coordinate was unreliable and often produced impossible hand poses**, and occluded fingers were mislocated. — [Maggioni et al., PMC11858933](https://pmc.ncbi.nlm.nih.gov/articles/PMC11858933/)
- GMH-D (MediaPipe with depth camera) validation, per a search snippet: final error was under 2.8 mm, and 3D task error was 0.89 cm with depth vs 3.68 cm for plain MediaPipe. — [Amprimo et al., arXiv 2308.01088](https://arxiv.org/pdf/2308.01088)
- A study of high-frame-rate (≥180 fps) MediaPipe video in 11 PD patients before and after medication reported a mean absolute frequency error of 0.229 Hz vs accelerometer. Full text could not be fetched; the numbers come from the search snippet only. — [Sensors 2022;22:7992, PMC9611677](https://pmc.ncbi.nlm.nih.gov/articles/PMC9611677/)

### Inferences
- A PWA can report dominant frequency with reasonable confidence (about ±0.5 Hz) when tremor is visible. It should report amplitude as a relative or trend metric, or as a coarse category, and not as a precise mm value.
- Use 2D image-plane coordinates (normalized x/y, scaled) and not MediaPipe z or world landmarks.
- Very mild tremor (TETRAS around 0.5, sub-mm) is likely below the detection floor of landmark tracking. Expect detection failures there and flag low-confidence results.
- Fingertip landmarks are more accurate than MCP landmarks, so for distal tremor, track fingertips (landmarks 8 and 12) and the wrist (0).

### Gaps
- No validation of MediaPipe **in the browser (JS/WASM Hand Landmarker)** at webcam frame rates was found. All validations used offline processing of phone video.
- There is no head-to-head comparison of MediaPipe vs OpenPose for tremor in the fetched sources. OpenPose was mentioned only as prior work.
- The lower amplitude detection limit has not been quantified in any study found.

## Q2. Frame rate, rolling shutter, browser timestamps, motion blur, exposure

### Takeaway
Pathological hand tremor is about 3–12 Hz, so 30 fps (Nyquist 15 Hz) is theoretically enough for frequency and has been validated (TremAn3 at 30 fps; retrospective videos at ≥25 fps). However, 60 fps is the common validated standard, and 120–240 fps slow-motion has been used to reduce blur and improve temporal resolution. In browsers, getUserMedia is often capped around 60 fps. requestVideoFrameCallback gives per-frame metadata, and its timestamps should be used rather than assuming a constant rate.

### Cited Findings
- Validated frame rates: 60 fps at 1080p (Friedrich 2024; VisionMD 2025; Williams et al. optical flow 2021); 120 fps slow-motion (Wolke 2025); 30 fps 720p webcam (Netukova 2026); ≥25 fps in retrospective clinical videos (Friedrich 2024). — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/); [PMC12690146](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690146/); [PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/); [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/); [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)
- Netukova et al. recommend a sampling rate of at least twice the highest expected tremor frequency, and they analysed 2–12 Hz at 30 fps. — [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)
- **Fluorescent-light flicker caused artifacts in 6 of 30 recordings.** The authors recommend natural daylight and switching fluorescent lamps off. — [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)
- One report says Chrome's getUserMedia limited a 120 fps-capable webcam to about 60 fps (Chrome 137, Windows 11, June 2025). — [discuss-webrtc thread](https://groups.google.com/g/discuss-webrtc/c/18EgTOMc5gA)
- requestVideoFrameCallback: `mediaTime` is the frame's presentation timestamp and is the recommended way to identify exact frames and detect dropped frames. The spec says metadata should be present for getUserMedia/WebRTC sources, but mediaTime may be zero for live streams, so `captureTime`, `expectedDisplayTime` or `presentedFrames` may be needed. — [web.dev rVFC article](https://web.dev/articles/requestvideoframecallback-rvfc); [WICG spec](https://wicg.github.io/video-rvfc); [MDN](https://developer.mozilla.org/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)
- A WebKit bug reports that iOS Safari shows floating-point imprecision in mediaTime, while desktop values matched ffmpeg exactly. — [WebKit bug 260798](https://bugs.webkit.org/show_bug.cgi?id=260798)
- Videos subsampled to 24–30 fps look noticeably blurred, from a video-quality study (not tremor research). — [LIVE-YT-HFR, arXiv 2007.11634](https://arxiv.org/pdf/2007.11634)

### Inferences
- Request `frameRate: {ideal: 60}` and record the actual achieved rate. Timestamp each processed frame (rVFC metadata or performance.now()), then resample to a uniform grid or use a Lomb-Scargle periodogram before the FFT, because browser frame delivery jitters and drops frames.
- If MediaPipe inference in WASM/WebGL cannot keep up with 60 fps, landmark sampling falls to the inference rate. Below about 25 Hz, effective sampling risks aliasing higher-frequency ET and enhanced physiological tremor (8–12 Hz). Show the user the effective sampling rate.
- Fallback option: record raw video at the full camera rate with MediaRecorder, then process offline frame by frame, since inference rate then no longer limits sampling. Note that MediaRecorder may use variable frame rate.
- Short exposure (good lighting) reduces motion blur. Ask for bright, flicker-free lighting. 50/60 Hz mains flicker can alias into the tremor band at some frame rates.
- Rolling shutter: no tremor-specific evidence found. For hand-scale motion at ≤12 Hz, skew is probably small compared with landmark error (inference).

### Gaps
- No study directly compares 30 vs 60 vs 240 fps tremor accuracy on the same recordings.
- No study of rolling-shutter effects on tremor estimates was found.
- No published validation of rVFC timestamp accuracy for live camera capture was found.

## Q3. Methods beyond landmarks: optical flow, Eulerian/phase-based magnification, pixel intensity

### Takeaway
Pixel-level methods are validated for **frequency** and do not need a hand model. They include optical flow (HOOF; LoA −0.38 to +0.35 Hz), frame-difference centre of mass (TremAn3), and phase-based motion. They respond to sub-pixel motion but give **relative** power, not absolute amplitude. Motion magnification is a visualization technique and has no tremor validation.

### Cited Findings
- Williams et al. 2021 (Sensors/PMC): Histograms of Oriented Optical Flow in a manually drawn hand bounding box, FFT, 2–14 Hz. 60 fps, 1080p, tripod about 1 m away. 37 videos (9 PD, 5 ET, functional tremor). Bias −0.01 Hz, LoA −0.38 to +0.35 Hz, MAE 0.10 Hz. 97% of videos within 0.5 Hz. **Cannot measure absolute amplitude**, and motion perpendicular to the camera may be missed. — [Williams et al., PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/)
- The same group's earlier abstract on pixel optical flow reported a mean difference of 0.05 Hz (LoA −0.26 to +0.36 Hz) vs accelerometer. — [ResearchGate abstract](https://www.researchgate.net/publication/363036965_248_Tremor_frequency_can_be_measured_using_smartphone_video)
- TremAn3, which tracks the centre of mass of frame differences in a region of interest: hand frequency ICC 0.60–0.67, and power is relative and depends on distance and angle. It is sensitive to low-contrast regions and background motion. — [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)
- Phase-based motion processing (Wadhwa et al. 2013) amplifies local phase changes in a complex steerable pyramid, needs no optical flow, and handles noise better than linear Eulerian magnification. Linear Eulerian magnification is limited to small motions, and large motions produce artifacts. — [Wadhwa et al., MIT](https://people.csail.mit.edu/nwadhwa/phase-video/phase-video.pdf)
- Quantifying motion magnification requires known sub-pixel ground truth, which real video lacks (preprint). — [arXiv 2609.04502](https://arxiv.org/html/2609.04502)

### Inferences
- A useful hybrid for a PWA: use MediaPipe to place the region of interest automatically, then use dense or sparse optical flow (e.g. Lucas-Kanade on fingertip patches) for sub-pixel motion. This combines automatic localization with lower jitter than per-frame landmark regression. This design is an inference and was not validated in the sources.
- Do not use Eulerian magnification for measurement. It could serve only as a visual aid for clinicians.

### Gaps
- No peer-reviewed study validating Eulerian or phase-based magnification for tremor amplitude was found.
- The sub-mm sensitivity of optical flow vs landmarks in tremor has not been directly quantified.

## Q4. Colored stickers, dots, ArUco/AprilTag, reflective markers on fingertips and dorsum

### Takeaway
**No peer-reviewed study validating colored stickers or fiducials for smartphone or webcam tremor measurement was found.** The evidence is indirect. Markers on the hand **can degrade MediaPipe hand detection** (documented in two studies), so markers and MediaPipe conflict unless the markers are small and few. A marker of known size is useful as a **scale reference**. Fiducial orientation (ArUco) is much more stable than marker position for joint angles, which supports using a dorsal-hand tag for pronation/supination and wrist flexion.

### Cited Findings
- Friedrich et al. noted that retroreflective markers could interfere with MediaPipe tracking, so they repeated experiments without markers. The VIPER-Tremor preprint argues that markers and sensors change the hand's appearance, which hurts tracking and external validity. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/); [VIPER-Tremor preprint](https://www.researchsquare.com/article/rs-3692906/v1)
- Maggioni et al. used only one marker per finger segment because **too many markers prevent MediaPipe from recognizing the hand**, and other studies reported the same problem. — [PMC11858933](https://pmc.ncbi.nlm.nih.gov/articles/PMC11858933/)
- Wolke et al. used the pixel size of a **9.5 mm fingertip mocap marker** to compute mm-per-pixel scaling for MediaPipe and Apple Vision 2D amplitude. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- ArUco with action cameras for finger joint angles: repeatability was 2.64–27.56° when angles were derived from marker positions, but 0.60–2.36° when derived from marker orientations. — [ResearchGate, Identify Finger Rotation Angles with ArUco](https://www.researchgate.net/publication/357633924_Identify_Finger_Rotation_Angles_With_ArUco_Markers_and_Action_Cameras)
- ArUco used for physiological tremor and fatigue in robot-assisted manipulation, with two orthogonal 1080p webcams and markers on an EMG armband (forearm, not fingers): repeatability 0.117 mm. — [PMC12231529](https://pmc.ncbi.nlm.nih.gov/articles/PMC12231529/)
- AprilTag has lower pose jitter than ArUco at small viewing angles but becomes worse at large angles (TopoTag comparison). — [TopoTag, arXiv 1908.01450](https://arxiv.org/pdf/1908.01450)
- A mobile AR study reported perceivable ArUco tracking latency. — [uOttawa thesis](https://ruor.uottawa.ca/server/api/core/bitstreams/c4d2487b-e0cc-4c5d-9366-2cd8bd93c58d/content)
- Colored-marker fingertip tracking with HSV thresholding plus morphology and contours is a standard hobby pipeline, but it has not been validated for tremor. — [GitHub Virtual-canvas](https://github.com/Shahriarmsakib/Virtual-canvas)
- Williams et al. note that pixel-intensity methods need high-contrast regions and are disturbed by background motion. TremAn3 recommends large, high-contrast regions of interest. — [PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/); [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)

### Inferences
- **Fingertip dots:** small (about 5–10 mm), matte, saturated-color dots (e.g. fluorescent green or magenta, which are uncommon on skin) could give sub-pixel centroid tracking with lower jitter than MediaPipe fingertip regression. Run MediaPipe on the same frames only for region-of-interest placement and quality control. Keep the markers few and small to avoid breaking MediaPipe detection. This is untested and should be validated in-house, for example against a phone IMU strapped to the hand.
- **Dorsum or side-of-palm fiducial:** a small printed ArUco/AprilTag (about 2–3 cm) on the back of the hand gives a full 6-DoF pose per frame. That allows **rotational tremor** (pronation/supination, wrist flexion/extension), which 2D landmarks capture poorly, plus a built-in metric scale. Orientation is more repeatable than position. The trade-offs are adhesion on a curved or sweaty dorsum, the need for a flat card, motion blur on the tag at high tremor amplitudes, and tag detection failing at oblique angles. JS ports of ArUco and AprilTag exist; their performance in the browser is untested here.
- **Reflective markers** are designed for IR mocap. Under room light with a phone camera they cause glare and blown highlights unless the flash illuminates them. Matte colored dots are probably more practical (inference).
- Color segmentation is sensitive to white balance and lighting. Use adaptive HSV/LAB thresholds calibrated at the start of each session, and lock exposure and white balance where the browser allows it (`applyConstraints` with exposureMode/whiteBalanceMode, which is supported on some Android Chrome builds; inference).
- Make markers optional ("enhanced mode"). The markerless path should remain the default, since the evidence supports it for frequency.

### Gaps
- No validated sticker, color-dot or fiducial tremor study (smartphone or webcam) with an accelerometer or mocap reference was found. The accuracy gain from markers for tremor is unquantified.
- No data was found on skin adhesion, sweat or marker-size trade-offs specific to tremor.

## Q5. Absolute amplitude (mm/cm) from monocular video

### Takeaway
Absolute amplitude needs a scale reference at the hand's depth. Validated options are: a known-size marker in the hand plane (Wolke), a ChArUco board or interpupillary distance (Friedrich), iris diameter plus monocular depth estimation (VisionMD), or phone depth sensors (Bungay pilot, LoA about ±1.2 cm). All assume the hand stays at a roughly constant depth. Motion toward or away from the camera is under-measured or distorted.

### Cited Findings
- Friedrich et al. calibrated pixels to metric units with a ChArUco board, or with interpupillary distance when no board was available. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- VisionMD assumes a 12 mm iris diameter (from MediaPipe face/iris landmarks, frames with head angles under 10°), then rescales from face depth to hand depth with MeTRAbs depth and a pinhole model. Iris diameter varies (11–13 mm), giving **up to 10% calibration error**. The method assumes a stable hand-to-camera distance. — [PMC12690146](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690146/)
- Bungay et al. (EMBC 2023 / arXiv) used phone depth measurement to convert pixels to cm. With 60 simulated-tremor videos from 2 healthy adults at 50/75/100 cm, Fitzpatrick skin types II and VI, Bland-Altman bias was 0.04 cm and **LoA −1.27 to +1.20 cm**. This was a pilot. — [arXiv 2304.14937](https://arxiv.org/abs/2304.14937)
- Wolke et al. scaled with the pixel size of a 9.5 mm marker and did not correct perspective. Amplitude error was still 5–7 mm median. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- 2D video misses motion perpendicular to the image plane. — [PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/)

### Inferences
- For a PWA, the most practical scale reference is a **known-size printed marker or card in the hand plane**, for example an ArUco tag on the dorsum, which also serves as a tracking target. Anatomical references (hand length from landmarks, iris) are second-best because they vary by about 10% or more between people.
- A bank card (85.6 × 54 mm, ISO/IEC 7810 ID-1) held at hand depth for a calibration frame is another option (inference).
- Report amplitude with an uncertainty band (at least ±10–20%), and prefer within-patient longitudinal comparison under the same recording setup.

### Gaps
- No comparison of scale-reference methods (marker vs hand length vs iris) against mocap in the same cohort was found.

## Q6. Camera placement and orientation; recording both hands

### Takeaway
The evidence favors a tripod or fixed phone, landscape, hands well lit against a plain background, at 1–3 m (closer if only the hands are framed). Choose the view so the tremor's main oscillation lies **in the image plane**: avoid a purely frontal view of the hand, and use above-and-to-the-side views. Both hands can be captured in one frame at about 2–3 m, but resolution per hand then drops.

### Cited Findings
- Wolke et al. (simulation): best accuracy from **above and slightly to the side**, degrading toward frontal. Avoid frontal views. — [PMC12008214](https://pmc.ncbi.nlm.nih.gov/articles/PMC12008214/)
- Williams et al.: for rest tremor, rest the forearm on a chair arm with the hand hanging and film the back of the hand. For postural tremor, extend the arm horizontally and **film from the side**. Frame only the hand and forearm at about 1 m, record 60 s, and discard the first 2 s. — [PMC8607978](https://pmc.ncbi.nlm.nih.gov/articles/PMC8607978/)
- Friedrich et al.: tripod, landscape, about 3 m, full body centred, neutral background, sleeveless top, jewellery and watches removed, hands visible at all times, no zoom. At least 5 s postural hold and at least 3 finger-to-nose repetitions per side. MediaPipe confidence threshold 0.5. Both arms were assessed (interlimb coherence computed). — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- VisionMD: seated, arm extended, palm down, held for about 10 s. Well lit, about 3 m away, face and hands visible. Avoid large proximal movement. — [PMC12690146](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690146/)
- TremAn3: tripod about 2 m away, plain background, both hands and head recorded in one 720p frame in the wing-beating pose. Daylight is preferred. — [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)

### Inferences
- Finger flexion/extension (vertical fingertip motion with the hand palm-down) is best seen from the **side**, with the camera axis perpendicular to the finger's sagittal plane. Lateral (ab/adduction) and side-to-side hand motion is best seen from **above or in front of the palm or dorsum**. Pronation/supination is mostly rotation about the forearm axis. Watch it end-on, along the forearm axis, or use a dorsal fiducial to get the rotation angle directly.
- One camera cannot capture all axes well. A guided two-pass protocol (side view, then top or front view) is more robust than one view.
- Both hands at once: a landscape frame at 1.5–3 m works (MediaPipe numHands = 2), with about 300–500 px per hand at 1080p. Simultaneous capture allows interlimb coherence, which helps separate ET from functional tremor. Per-hand pixel resolution falls, which matters for sub-mm amplitudes (inference).

### Gaps
- No empirical study compares camera angles for distinguishing tremor axes in patients. Wolke's angle data comes from simulation only.

## Q7. Commercial and research apps and tools

### Takeaway
Several research tools and a few commercial platforms measure tremor from video. Frequency is validated; amplitude is validated mainly against clinical ratings or manual annotation. None is browser-native with published validation as far as found.

### Cited Findings
- VIPER-Tremor / Friedrich et al. (MediaPipe smartphone video, ET with DBS), validated against mocap and accelerometer. Results are in Q1. — [PMC11192937](https://pmc.ncbi.nlm.nih.gov/articles/PMC11192937/)
- VisionMD (open-source, postural tremor module, YOLO hand model, iris-based scaling): amplitude ICC > 0.99 vs manual annotation, rho = 0.83 with UPDRS. — [PMC12690146](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690146/)
- TremAn3 (open source; webcam intensity centre-of-mass): hand frequency ICC 0.60–0.67 vs IMU. — [PMC12899472](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899472/)
- Machine Medicine KELVIN: a commercial AI video platform for MDS-UPDRS Part III, with a 2024 paper on deep learning for Parkinsonian tremor severity estimation. Detailed numbers were not retrieved because the fetch failed. — [Machine Medicine research page](https://machinemedicine.io/en/research/tremor-severity-2024/); [arXiv 2409.02011](https://arxiv.org/abs/2409.02011); [Sibley et al. 2022, J Parkinsons Dis](https://doi.org/10.3233/JPD-223493)
- Systematic review of AI video tools in PD (Sensors 2025), listed as a broader source. Not fetched. — [MDPI Sensors 25(20):6373](https://www.mdpi.com/1424-8220/25/20/6373)
- An open-source webcam tremor quantifier (optical flow plus FFT, no neural nets) exists as a non-peer-reviewed hobby project. — [GitHub hand-tremor-quantifier](https://github.com/helinmelisa/hand-tremor-quantifier)
- Bungay et al. smartphone amplitude pilot (depth-based scaling). — [arXiv 2304.14937](https://arxiv.org/abs/2304.14937)

### Inferences
- The field supports a **frequency-first** PWA with relative amplitude tracking. Claims of absolute mm amplitude should be framed as estimates.

### Gaps
- KELVIN's tremor-specific performance numbers and regulatory status were not verified.
- No validated browser-based (WASM MediaPipe) tremor app was found.

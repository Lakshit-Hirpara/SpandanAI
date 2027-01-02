# Acoustic data collection protocol

## Objective
Collect repeatable pump recordings with the planned dual-INMP441 arrangement: one pump-facing microphone and one ambient reference. This is a collection protocol, not a claim that performance targets have been achieved.

## Configuration
- Sampling rate: 16 kHz.
- Labelled window: 2 seconds.
- Preserve raw audio and derived features separately.
- Record firmware, microphone placement, pump ID, session ID, and timestamp.

## Labels
Use healthy, cavitation_suspected, misalignment_suspected, dry_run_suspected, bearing_fault_suspected, and uncertain. Assign fault labels only when substantiated by an authorised operator or qualified reviewer. Never deliberately damage a pump to obtain examples.

## Procedure
1. Obtain site permission and inspect the pump.
2. Mount microphones consistently and capture an ambient baseline.
3. Record operating windows with timestamps and operating context.
4. Note load, water availability, and nearby noise.
5. Review labels independently where possible.
6. Mark clipping, corruption, and uncertain examples explicitly.

Split data by pump or recording session, not adjacent windows, to reduce leakage. Keep a manifest with file hash, label, pump ID, session ID, and reviewer notes.
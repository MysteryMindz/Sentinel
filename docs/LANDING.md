# Landing-page acceptance and release

Visitor journey: understand the product, explore the animated entry/dwell/incident sequence, then open the working workspace or a specific comparison/evidence view. The existing product identity and application are preserved. No new dependency or external tracking is introduced.

| Requirement | Implementation | Evidence |
|---|---|---|
| Animated, responsive introduction | public/index.html, landing.css, landing.mjs | Chrome at 390, 768 and 1440 pixels; rendered screenshot review |
| Controllable motion | Pause/play, manual decision stages; reduced-motion preference | Browser button state and visible decision state assertions |
| Complete navigation | Workspace CTA and feature deep links, mobile menu, native FAQs, dashboard Home link | Browser transition and direct rules route |
| Keep operations working | Original entry moved to dashboard.html; shared application unchanged | Existing Node suite and API-backed browser journey |
| Publishable source | No application dependencies; build includes both entry points | Syntax check, build, Git archive CRC |

Initial browser acceptance test failed because the landing heading did not exist. After implementation the same test passed. A single rendered review found the entrance clip temporarily obscuring sequence controls; the clipping was removed. Final confirmation and production checks are recorded in LANDING-VALIDATION.json and PUBLIC-VALIDATION.json.

The public release is a static browser application. Real GPU/PipeGen qualification and a judge-accessible source repository remain outstanding. The push command requires the user's GitHub URL and authenticated Git.

Rollback: redeploy the previous production deployment dpl_7b6MqMtv1QRX6h71RNwRdB9iY36X to restore the previous root dashboard. No data migration is required.

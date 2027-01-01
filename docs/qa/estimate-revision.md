# Revised estimate approval

Use a disposable local demo database. Run `npm start` and open the owner and company portals in separate browser profiles. See DEMO_ACCESS.md for the demo workflow.

1. Request service for one pump and note its request ID. Have the company send an itemized estimate.
2. Leave the owner view open on the first version. In the company portal, revise a line item and send the updated estimate.
3. Try approving the old version from the original owner tab. Either the view should refresh first or the stale approval should be rejected. Verify that the company cannot assign a technician yet.
4. Refresh the owner view. Check the revised line item and total before approving the current version.
5. Assign a technician and reload both portals. Verify that the same request shows the current estimate and assignment.

For a failure, record the step, estimate versions and displayed status. Exclude credentials and activation codes.

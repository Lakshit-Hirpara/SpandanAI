# Spandan AI demo access

Use these fictional credentials with `npm start` at <http://127.0.0.1:3000/login>. The login page also offers **Enter Owner Demo** and **Enter Admin Demo** in demo mode.

| Account | Email | Password |
| --- | --- | --- |
| Owner · Riya Patel · 5 devices | `owner@spandan.example` | `SpandanOwner!26` |
| Second owner · Milan Desai · 2 devices | `second@spandan.example` | `SpandanOwner!26` |
| Company administrator | `company@spandan.example` | `SpandanCompany!26` |

## One-time demo activation codes

| Code | Device | Suggested use |
| --- | --- | --- |
| `SPANDAN-GROW-26` | `SP-1011` | Register a new owner |
| `SPANDAN-FIELD-26` | `SP-1012` | Attach a second device to an existing account |
| `SPANDAN-WATER-26` | `SP-1013` | Try another activation |
| `SPANDAN-EXPIRED-26` | `SP-1014` | Confirm the expired code message |

Each valid code works once per database. To run from fresh demo data while keeping your current changes, use a different database file and port:

```sh
DATABASE_PATH=./data/fresh-demo.sqlite PORT=3001 npm start
```

## Run the owner-to-company demo

1. Enter the owner demo. On **Overview**, select **North Field Pump** in **Alert simulator** and choose **Start**. Wait six seconds for the critical alert. You can check the same status in **Devices** and **Map**.
2. Open the alert and select **Request inspection**. The form includes the device and alert evidence. Send it to the company.
3. In another browser profile or incognito window, enter the company demo. Open the new case under **Requests**, select **Accept for review** and then **Prepare estimate**. Enter the items, charges and estimated duration, and send the estimate.
4. Return to the owner's request to review the exact total and select **Accept estimate**.
5. In the company portal, select **Assign technician** and enter a fictional technician, contact and visit window in India Standard Time. The owner sees the assignment and visit window and can print the service summary. The company can also start the visit, record the diagnosis and actual charges, and close the request.

The owner demo includes a ready-to-review quote for **Orchard Borewell** if you want to demonstrate approval and scheduling without first creating a request. **Replay alert** on a device with a ready simulator demonstrates a labelled device-event replay.

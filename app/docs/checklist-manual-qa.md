# Checklist manual QA

1. Sign in to one account in browser tabs A and B. Open a Work Meeting conversation in A and Today in B.
2. In A, mark a task done. Confirm its checkbox, progress, digest open-task count, output markdown, and the Today slide update. In B, confirm the same task converges after the cross-tab message/refetch.
3. Repeat in both directions for a Buy item and a Sell item. Confirm each type's progress and Copy list `[x]`/`[ ]` markers.
4. Reload both tabs and verify checked state persists. Confirm the Today bubble/counts reflect live open checklist totals.
5. Go offline, toggle a task and list item, return online, and confirm pending mutations resume and both tabs converge.
6. Re-run the conversation and use manager redo where available. Confirm checked tasks/list items retain state, and list items are not duplicated.
7. Force a PATCH failure (for example, block the request in browser devtools). Confirm every visible copy rolls back and the Retry toast appears.
8. Verify checkbox keyboard operation with Space, focus retention during updates, and the All done card after checking the final item.
9. Check responsive layout at 375 px, 768 px, and 1280 px.

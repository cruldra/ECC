---
use: Tripo Studio: make a 3D model from text or images, texture, rig, animate, split and export it with the user's own Studio credits (生成 3D 模型, 图生模型, 贴图, 绑骨骼, 导出 glb/fbx).
mcp: https://msapi.tripo3d.ai/mcp
---

Sign in once with `clis tripo login`; it opens the browser, and the user signs in to Tripo Studio. Then `clis tripo tripo_text_to_model prompt="…"`. Tools that make something cost credits: say what you will make before the first one.

1. **Start.** Every write takes an `idempotency_key`; use one key per thing you want made, and the same key when you send that call again. After an unclear failure, look the task up by its key (`tripo_get_model_task_by_idempotency_key`) before sending it again. `prompt_text` goes in word for word, up to 2000 characters.
2. **Wait.** Poll `tripo_get_model_task` or `tripo_get_image_task` until the task has ended; `submit` only means it was accepted. The result has `model_ids`, `image_ids` or `motion_id`.
3. **Download.** `tripo_get_model_asset` has a preview picture, the part names and the animations, never the file. Call `tripo_export_model`, then `tripo_get_model_export` with its `export_id`. `fbx` and `obj` need `texture_packaging`; leave it out for `glb`, `stl`, `usdz` and `3mf`.
4. **Upload.** `tripo_create_image_upload_grant` or `tripo_create_model_upload_grant`, then send the file with an HTTP PUT to the address it returns, then use its `object_key`.

`concurrency_limit_reached`: the plan runs only so many tasks at once; look at `tripo_list_active_model_tasks` and send one after the other. Never print grants or signed addresses. Lists take `page_size`, not `limit`.

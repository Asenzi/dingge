---
name: mp-screenshot-to-page
description: Recreate a supplied screenshot or design reference as a pixel-perfect (1:1) mini-program page or web page in the project's existing stack. Use when the user asks to copy, match, or reproduce a UI from an image; preserve the reference instead of redesigning unless they explicitly ask for a redesign.
---

# Screenshot to Page

Turn the supplied visual reference into the closest practical pixel-level implementation in the user's existing project. Support WeChat mini-programs and web apps. Target no more than 2 screenshot pixels of measurable geometry error at the reference viewport. “100% identical” is the fidelity target, not a guarantee: measure and compare rendered output, fix visible differences, and report any parts that cannot be reproduced exactly.

## 0. 严格依据参考图，禁止凭感觉擅自修改

- **参考图是视觉还原的依据。禁止凭感觉、个人审美或框架默认值擅自修改。** 不以“看着差不多”“大约调大一点”或固定百分比增减代替测量和截图对比；用户已有参考图时，主动重新查看对应区域，不能让用户反复提醒。
- **字号不等于字体样式。** 用户要求调整文字大小时，只调整有依据的字号及必要的布局参数；未经要求，不连带替换字体家族、字重、斜体或其他文字样式。不能仅凭模糊截图认定某种字体。字体无法确认时，保留现有字体，明确记录不确定性，不将猜测描述为已确认。
- **按板块逐步对齐，不一次凭估计修改整页。** 先列出参考图中的板块及对应区域，按视觉顺序完成“测量 → 修改当前板块 → 同尺度截图对比 → 修正偏差”，当前板块达到既定误差目标或明确记录无法消除的限制后，再处理下一板块。此流程是代理自行执行的校准步骤，不要求用户逐板块确认。
- 每个板块分别核对：**每类文字的字号、行高、字间距、文字之间的间距、文字与图片/图标的间距；每种图标的实际可见宽高、图标之间的间距、图标与容器边缘的距离及对齐；板块内部的内外边距，以及相邻板块之间的水平和垂直间距。** 不能只修改标题而漏掉副标题、说明、元数据、按钮文字或交互状态中的文字。
- **逐个测量圆角值。** 分别对齐板块、卡片、封面、按钮及控件各个可见角的圆角；参考图无圆角则不添加。不得用一个通用圆角值覆盖全部组件。图标尺寸以可见图形为准，同时检查素材透明留白，不能只核对图片元素外框。
- 为当前板块保留简洁的校准记录：`元素/关系 | 参考图测量值 | 缩放依据 | 实际渲染值 | 偏差/不确定项`。字号需要结合实际文字高度、基线和换行核验，不能把字形像素高度直接认作 CSS font-size。用户局部截图只约束其对应板块；不可由局部宽度推断整页视口，或擅自修改其他板块。
- 一个板块修改完成后，复查相邻板块间距与共享样式，防止局部调整影响已对齐区域。最后检查整页的板块间距、文字层级、图标比例和圆角一致性。**仅检查计算样式或代码生效，不能称为已经严格匹配参考图；必须完成实际渲染与参考图对比。**

## 1. Resolve the target and constraints

- Confirm the selected screenshot/design and the exact page or state it represents. If no image is attached or clearly selected, ask for it before implementation.
- Inspect the project instructions, current page, framework, design tokens, reusable components, assets, and run/preview workflow. Modify the existing app in its established style; do not scaffold a separate app unless asked.
- Identify the intended output from the project: WeChat mini-program (WXML/WXSS/JS/TS or its existing framework), web app (React/Vue/etc.), or a companion preview only if requested or needed to inspect a mini-program page.
- Record the reference image's pixel dimensions and the target viewport/device dimensions. Do not assume an iPhone model, 3x scale, 750rpx canvas, 375×812 viewport, or that all CSS pixels map directly to screenshot pixels.
- Distinguish app-owned content from operating-system, browser, and WeChat chrome. Recreate chrome only when it is part of the requested page or the target runtime requires a matching custom navigation bar.
- Ask only for missing information that blocks faithful implementation, such as which of several references is authoritative or which page in the project should be changed. Otherwise proceed and state any necessary assumption.

## 1A. Resolve unknown screenshot size and scale automatically

The user only needs to supply the screenshot. Read its actual raster width and height from the file; do not ask the user to measure it. Image pixels, CSS pixels, device pixel ratio (DPR), browser zoom, and image resizing are separate quantities. A 700-pixel-wide screenshot does not establish a 700-CSS-pixel viewport. Its original DPR or viewport cannot always be recovered from the image alone.

Choose the baseline in this order:

1. Use the user's explicitly specified target viewport when provided.
2. For an existing page, inspect its actual content viewport, responsive breakpoints, container widths, and runtime scale. Preserve the intended desktop/mobile layout shown in the reference.
3. If no target is known, use the reference's content width as a provisional CSS viewport at DPR 1 for reproducible comparison. Record this as a working assumption, not the original device's known dimensions. Do not block implementation to ask for screenshot dimensions.

First locate the actual page-content rectangle. Exclude image margins, device mockups, browser toolbars, and system chrome unless explicitly requested. Record crop offsets. A long full-page screenshot's total height is document height, not necessarily viewport height; a partial screenshot may not expose the viewport's boundaries. Do not infer a fixed page height or stretch content to fit either case.

For the same layout composition, let reference content width be `Wr` image pixels and target content width be `Wt` CSS pixels. Use `s = Wt / Wr` to map reference geometry to target CSS geometry: `x_css = (x_image - crop_left) * s`, `y_css = (y_image - crop_top) * s`, and lengths `length_css = length_image * s`. Apply the same scale to both axes for this initial mapping. Inspect font metrics, line wrapping, borders, and shadows after rendering rather than treating this mapping as sufficient verification.

Never independently stretch horizontal and vertical dimensions merely because two screenshot aspect ratios are close. That distorts icons, circles, text, and corner radii. Investigate differences in crop, browser chrome, viewport height, safe areas, scrolling, or responsive reflow. Use a consistent mapping for equivalent content; allow normal document flow and scrolling for extra height. Preserve sticky/fixed behavior relative to the actual viewport.

When a different viewport crosses a responsive breakpoint, use evidence from the existing project or supplied alternate references to adapt the layout. A single screenshot only establishes one visible layout state. Preserve its visual hierarchy and assets, record inferred responsive behavior, and do not claim every viewport is proven identical. Prefer real CSS layout with suitable containers and constraints over scaling an entire page with `transform: scale()` or rasterizing the UI into a background image.

## 2. Measure the reference before coding

Inspect the full screenshot at native resolution. First divide it into clear visual sections, then into blocks and a component tree. Usually each visually coherent block should be implemented as its own component; keep repeated or independently interactive pieces reusable, and avoid both one giant page component and needless components for every text node. Implement and compare one section at a time, then check the assembled page.

Build a measurement sheet for every section and component, not just the page as a whole. Record:

- viewport and safe-area boundaries;
- section, card, image, and control bounding boxes;
- alignment, margins, padding, gaps, and overlap;
- font family/style where identifiable, size, weight, line height, letter spacing, wrapping, and text alignment;
- colors sampled from flat regions, plus border, radius, shadow, opacity, and gradient;
- image/icon identity, crop, aspect ratio, and fit;
- fixed/sticky elements, scroll regions, and visible interaction state.

For each block/component, explicitly record its x/y position, width/height, outer margin, inner padding, child spacing, text size and line height, foreground/background colors, border, corner radius on each visible corner, and whether a shadow exists (including its color, blur, spread, and offset when measurable). Do not infer a default radius or shadow from the framework. Measure it from the image. Mark uncertain values rather than quietly guessing.

Treat **2 px in the reference content image's coordinate space** as the maximum target difference for measurable edges, positions, dimensions, and spacing after registering both images to a common scale. At target CSS scale `s`, this corresponds to `2 * s` CSS pixels; if capture scale is `d` raster pixels per CSS pixel, it corresponds to `2 * s * d` captured pixels. Record the coordinate space with every reported error. Do not silently loosen tolerance when the target image is larger. Convert measurements only after establishing the mapping. Recheck every block after rendering. Font rasterization and image compression can affect pixel colors without moving layout edges; evaluate geometry and appearance separately. If an asset, font, platform, or system-owned surface prevents the target match, identify the exact limitation and report measured residuals where available. Never claim a perfect match from visual estimation alone.

Use image inspection or pixel-analysis tools when available, then visually confirm ambiguous measurements. Sample flat background and component colors from the source screenshot. Measurements are evidence, not a substitute for understanding the layout. For long pages, inspect and compare each relevant scroll region, not only the first viewport.

For mini-programs, derive `rpx` from the actual screenshot width and known design canvas only when that relationship is supported by the reference or project. Account for safe areas, status/navigation bars, custom navigation, and bottom insets using the project's existing conventions. For web pages, implement at the reference viewport first; add responsive behavior when the project or request calls for it without changing the reference-size composition.

## 3. Reuse the real design inputs

- Prefer supplied original assets, fonts, icons, and project components. Search the project before recreating an asset.
- **Never draw, generate, trace, or hand-recreate UI icons.** This prohibition includes CSS shapes, inline SVG authored to imitate the reference, canvas, AI-generated icons, emoji, and manually assembled strokes/shapes. Do not ask whether drawing is acceptable; it is never allowed for this skill.
- For every visible UI icon, first search the project's existing assets/components, then search Iconfont using the available Iconfont MCP tool (`mcp__iconfont__search_icons`) with relevant keywords and inspect enough candidates to find the closest exact match. Compare silhouette, stroke/fill, weight, proportions, and available variants. Use an exact existing/Iconfont match when available, preserving the measured rendered size and alignment.
- If Iconfont has no exact match, search relevant terms/synonyms or icon families and inspect the original screenshot for a clean, high-resolution crop of that exact icon. Use that source crop only when it is clean and suitable as a static asset. If neither source exists, do not insert a hand-drawn or merely similar substitute; leave a clearly documented asset placeholder only when needed to keep layout measurable, and report which icon is missing and that Iconfont/source-asset searches found no exact match.
- For a distinctive image or logo with no source asset, crop it from the reference only if the crop is clean, high-resolution enough, and is not editable text or a live control. Otherwise use the closest project-compatible source and disclose the difference.
- Do not replace exact visual assets with generic placeholders or emoji, and never draw or generate a replacement icon. Do not generate a different image when the supplied reference contains a specific image that can be reused.
- Preserve all visible copy, punctuation, numbering, and line breaks when fidelity is requested. Do not silently fix typos or change labels. Report suspected source errors separately.
- Preserve the reference's structure and styling. Do not “improve” the design, invent sections, or add product behavior unless the user asks for a redesign or the project requires a functioning control.
- Do not introduce extra colors, gradients, background fills, shadows, borders, or decorative effects. Reproduce only what is visible in the reference; if the background is a single flat color, sample and use that color rather than inventing a palette.
- Match each block's corner radius and shadow independently. Do not apply a global radius, card shadow, or framework default to blocks where the screenshot does not show it.

## 4. Implement in the existing stack

- Match the reference section by section: hierarchy, dimensions, outer/inner spacing, typography, line height, colors, imagery, icon size/alignment, per-corner radii, shadows, and alignment before polishing code.
- Use existing layout primitives and components where they help fidelity. Avoid broad refactors and unrelated changes.
- Implement interactions visible in the reference when they are part of the page's expected use: selected states, inputs, tabs, menus, and primary actions. Keep behavior within the requested scope; do not invent backend integration or persistence.
- In a mini-program, use valid platform markup and styles, stable list keys, and the project's navigation/safe-area utilities. Avoid assuming web-only CSS behavior is supported by WXSS.
- In a web app, use the existing framework and stylesheet conventions. Avoid fixed-size hacks outside the reference viewport when a constrained responsive rule can preserve the same composition.
- Keep a measurement note only when it is useful for a later iteration; do not add permanent helper scripts or documentation for a one-off page without a concrete need.

## 5. Render, compare, and correct

Visual comparison is part of this skill's deliverable. A successful build alone does not establish screenshot fidelity.

1. Run the existing project preview or the target runtime at the reference viewport and state. Use a mini-program simulator/devtools for native behavior where available; use a browser preview for web pages.
2. Capture the rendered page at the chosen target CSS viewport and record the actual viewport, screenshot raster dimensions, DPR, zoom, scroll position, and interaction state. Verify the capture dimensions instead of assuming the browser window size equals its content viewport. Wait for fonts and images to finish loading and stabilize animations before capture.
3. Align equivalent content regions using the previously recorded crop and uniform scale. Prefer matching capture settings that avoid resampling. If reference and capture raster sizes differ, normalize a comparison copy into the reference content coordinate space with one documented uniform scale; retain the original capture. Do not independently stretch axes, move individual sections, or warp images to conceal differences. Compare long pages in corresponding scroll regions and evaluate fixed elements separately when needed.
4. Inspect the aligned reference and render side by side and with an overlay or difference image when tools permit. Check every component's edges, dimensions, spacing, per-corner radii, icon silhouette, shadows, flat colors, text size, baselines, and line wrapping. Report measured geometric deviations by section; a global image-similarity score alone cannot establish fidelity.
5. Fix the largest structural/layout differences first, then typography, assets, colors, and fine details. Repeat capture and comparison until measurable geometry meets the 2-reference-pixel target and visible details match, or a specific limitation prevents further progress. Do not stop after building successfully or making one approximate visual pass.
6. If preview or capture is unavailable, do not claim pixel-perfect verification. Complete the source work that can be done, state what could not be inspected, and give the user the exact next step needed to verify it.

Do not run unrelated tests. Run the project's relevant build, syntax, or checks only when they are needed to validate this page or are required by the project's instructions.

## 6. Separate exact reproduction from redesign

If the user explicitly asks for a redesign, first identify which content and brand elements must remain, then make the requested design changes. Keep the original screenshot as the baseline and describe redesigned differences separately. A request to “make it look exactly like this” is not permission to redesign.

## Handoff

Summarize:

- which page/files changed;
- what was matched, source raster dimensions and content crop, target CSS viewport, and the scale/DPR used for comparison;
- whether a rendered screenshot comparison was completed and the remaining visible differences;
- any ambiguous or apparently incorrect source content that was preserved.

Never claim “100% identical” unless the same-size rendered result was actually compared and no visible differences remain. Prefer a precise statement such as “matched at 390×844; the dynamic system status bar may differ by device.”

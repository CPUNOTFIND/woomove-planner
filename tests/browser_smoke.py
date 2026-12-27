"""Optional offline browser smoke test; requires Playwright and local Chromium."""
from pathlib import Path
from os import environ
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    binary=environ.get("WOOMOVE_CHROMIUM")
    browser=p.chromium.launch(headless=True, **({"executable_path":binary} if binary else {}))
    context=browser.new_context(viewport={"width":1440,"height":1040},device_scale_factor=1,
                                accept_downloads=True,reduced_motion="reduce")
    errors=[];unexpected=[]
    allowed={(root/name).as_uri() for name in ["index.html","styles.css","src/core.js","src/demo.js","src/app.js"]}
    def route(r):
        if r.request.url in allowed or r.request.url.startswith(("blob:","data:")):
            r.continue_()
        else:
            unexpected.append(r.request.url)
            r.abort()
    context.route("**/*",route)
    page=context.new_page()
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"index.html").as_uri())
    expect(page.locator("#countSource")).to_have_text("7",timeout=10000)
    assert page.locator("#countCreate").inner_text()=="4"
    assert page.locator("#countBlock").inner_text()=="0"
    page.screenshot(path=root/"docs/demo-preview.png",full_page=True)
    page.locator("#badDemoBtn").click()
    assert page.locator("#statusPill").text_content()=="Blocked"
    page.screenshot(path=root/"docs/blocked-preview.png",full_page=True)
    page.locator("#tableZone tbody tr").filter(has_text="parent_unresolved").get_by_role("button",name="Edit / map").click()
    page.locator("#editParent").fill("BAG-100")
    page.locator("#applyEdit").click()
    assert page.locator("#statusPill").text_content()=="Ready for review"
    page.locator("#ack").check()
    assert page.locator("#stageFiles button").count()==4
    with page.expect_download() as d:
        page.get_by_role("button",name="↓ 02-create-variations-DRAFT.csv (2)").click()
    data=Path(d.value.path()).read_text()
    assert "id:500" in data and "MUG-200" in data and "id:101" not in data
    page.locator("#fieldStock").check()
    assert not page.locator("#ack").is_checked()
    with page.expect_download() as d:
        page.get_by_role("button",name="↓ Decision report (.csv)").click()
    assert "target-only (retain)" in Path(d.value.path()).read_text()
    page.get_by_role("button",name="Target only").click()
    assert page.locator("#tableZone").get_by_text("KEEP-PEN",exact=True).count()==1
    # Actual file picker + untrusted name/value displayed as literal text.
    page.locator("#sourceFile").set_input_files({
        "name":"source.csv","mimeType":"text/csv",
        "buffer":b"ID,Type,SKU,Name,Regular price,Sale price\n1,simple,TEST,<img src=https://example.invalid/x>,10,\n"})
    expect(page.locator("#sourceTitle")).to_have_text("source.csv")
    assert page.locator("#reviewCsv").is_disabled()
    expect(page.locator("#targetTitle")).to_have_text("Target catalog")
    page.locator("#targetFile").set_input_files(str(root/"examples/target.csv"))
    expect(page.locator("#countSource")).to_have_text("1")
    page.get_by_role("button",name="Products",exact=True).click()
    assert page.locator("#tableZone img").count()==0
    assert "<img src=https://example.invalid/x>" in page.locator("#tableZone").inner_text()
    page.locator("#sourceFile").set_input_files({"name":"invalid.csv","mimeType":"text/csv","buffer":b"\xff\xfe"})
    expect(page.locator("#notice")).to_contain_text("rejected")
    assert page.locator("#reviewCsv").is_disabled()
    page.set_viewport_size({"width":390,"height":844})
    page.once("dialog",lambda dialog:dialog.accept())
    page.locator("#demoBtn").click()
    page.screenshot(path=root/"docs/mobile-preview.png",full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors,errors
    assert not unexpected,unexpected
    context.close()
    print("Browser:",browser.version)
    browser.close()
    print("Actual file:// browser workflow, invalid/unsafe files, download gate, edit and mobile layout passed; 0 unexpected network requests.")

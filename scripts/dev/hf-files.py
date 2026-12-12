import json, sys, urllib.request
def tree(repo, rev, sub=""):
    url = f"https://huggingface.co/api/models/{repo}/tree/{rev}/{sub}"
    return json.load(urllib.request.urlopen(url))
for repo, rev in [("onnx-community/Qwen2.5-0.5B-Instruct", "22942cb7d7ba4cc81bb4673549ca4d4614469b5e"), ("Xenova/all-MiniLM-L6-v2", "751bff37182d3f1213fa05d7196b954e230abad9")]:
    print("==", repo)
    for sub in ["", "onnx"]:
        for f in tree(repo, rev, sub):
            if f["type"] != "file": continue
            n = f["path"]
            if n.endswith((".onnx", ".json", ".txt", ".onnx_data")) and ("q4" in n or "quantized" in n or not n.startswith("onnx/")):
                print("  %-40s %12d %s" % (n, f["size"], (f.get("lfs") or {}).get("oid", "")[:16]))
d = json.load(urllib.request.urlopen("https://huggingface.co/api/models/Qwen/Qwen2.5-0.5B-Instruct"))
print("Qwen base license:", (d.get("cardData") or {}).get("license"))

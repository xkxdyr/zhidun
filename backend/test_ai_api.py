"""Test AI model API connectivity with full keys"""
import asyncio
import httpx
import sys
sys.stdout.reconfigure(encoding='utf-8')

MODELS = [
    {
        "name": "test01 (mimo-v2.5) [default]",
        "endpoint": "https://api.xiaomimimo.com/v1/chat/completions",
        "api_key": "sk-cbwlqwb2494yxxnt4k0vv45eqfxjqr9iwlmewh5mx3t1rjfb",
        "model": "mimo-v2.5",
    },
    {
        "name": "test02 (deepseek-v4-pro)",
        "endpoint": "https://api.deepseek.com/v1/chat/completions",
        "api_key": "sk-a19546ef3cd444e5b5e04cd307cea291",
        "model": "deepseek-v4-pro",
    },
    {
        "name": "test03 (mimo-v2.5-pro)",
        "endpoint": "https://api.xiaomimimo.com/v1/chat/completions",
        "api_key": "sk-cbwlqwb2494yxxnt4k0vv45eqfxjqr9iwlmewh5mx3t1rjfb",
        "model": "mimo-v2.5-pro",
    },
]

async def test_model(m):
    print(f"\n=== Testing: {m['name']} ===")
    print(f"  Endpoint: {m['endpoint']}")
    print(f"  Model: {m['model']}")
    print(f"  Key prefix: {m['api_key'][:15]}...")

    payload = {
        "model": m["model"],
        "messages": [
            {"role": "user", "content": "What is phishing fraud? Answer briefly in English."}
        ],
        "max_tokens": 200,
        "temperature": 0.5,
    }
    headers = {
        "Authorization": f"Bearer {m['api_key']}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(m["endpoint"], json=payload, headers=headers)
        elapsed = resp.elapsed.total_seconds()
        print(f"  HTTP {resp.status_code} ({elapsed:.1f}s)")

        if resp.status_code == 200:
            body = resp.json()
            choices = body.get("choices", [])
            if choices:
                content = choices[0].get("message", {}).get("content", "")
                usage = body.get("usage", {})
                print(f"  Tokens: {usage}")
                print(f"  Response: {content[:300]}")
                print(f"  [OK] Success")
                return True
            else:
                print(f"  Body: {resp.text[:300]}")
                print(f"  [FAIL] No choices")
                return False
        elif resp.status_code in (401, 403):
            print(f"  Body: {resp.text[:300]}")
            print(f"  [FAIL] Auth error - API key invalid")
            return False
        else:
            print(f"  Body: {resp.text[:300]}")
            print(f"  [FAIL] HTTP {resp.status_code}")
            return False
    except httpx.TimeoutException:
        print(f"  [FAIL] Timeout")
        return False
    except Exception as e:
        print(f"  [FAIL] Exception: {e}")
        return False

async def main():
    results = {}
    for m in MODELS:
        results[m["name"]] = await test_model(m)

    print("\n" + "=" * 50)
    print("=== Summary ===")
    for name, ok in results.items():
        status = "[OK] Available" if ok else "[FAIL] Unavailable"
        print(f"  {name}: {status}")

if __name__ == "__main__":
    asyncio.run(main())

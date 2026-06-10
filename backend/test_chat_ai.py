"""Debug login and chat endpoint"""
import asyncio
import httpx
import sys
sys.stdout.reconfigure(encoding='utf-8')

async def main():
    base = "http://localhost:2350"

    async with httpx.AsyncClient(timeout=60.0) as c:
        # Login
        print("=== Login ===")
        r = await c.post(f"{base}/api/auth/login", json={
            "username": "admin", "password": "admin"
        })
        print(f"Status: {r.status_code}")
        print(f"Headers: {dict(r.headers)}")
        print(f"Content-Type: {r.headers.get('content-type')}")
        print(f"Raw body (first 500 chars): {r.text[:500]}")
        
        if r.status_code == 200 and r.text.strip():
            try:
                data = r.json()
                token = data.get("access_token", "")
                user_id = data.get("user", {}).get("id", "")
                print(f"\nToken: {token[:30]}...")
                print(f"User ID: {user_id}")
                
                if token and user_id:
                    headers = {"Authorization": f"Bearer {token}"}
                    
                    # Test chat with use_ai=True
                    print("\n=== Chat (use_ai=True) ===")
                    r2 = await c.post(
                        f"{base}/api/chat/{user_id}",
                        json={"message": "我收到一条中奖短信，这是诈骗吗", "use_ai": True},
                        headers=headers,
                    )
                    print(f"Status: {r2.status_code}")
                    print(f"Body: {r2.text[:600]}")
                    
                    # Check call logs
                    print("\n=== Call Logs ===")
                    r3 = await c.get(f"{base}/api/admin/model-call-logs?page_size=5", headers=headers)
                    print(f"Status: {r3.status_code}")
                    if r3.status_code == 200:
                        d = r3.json()
                        total = d.get("data", {}).get("total", 0)
                        print(f"Total logs: {total}")
                        items = d.get("data", {}).get("list", [])
                        for item in items:
                            status = "OK" if item.get("success") else "FAIL"
                            print(f"  [{status}] model={item.get('model_name')} scenario={item.get('scenario')} error={str(item.get('error_message',''))[:60]}")
            except Exception as e:
                print(f"JSON error: {e}")
        else:
            print("[FAIL] Login failed")

if __name__ == "__main__":
    asyncio.run(main())

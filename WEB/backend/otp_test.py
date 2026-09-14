import requests

base = 'http://127.0.0.1:8000'
print('Sending OTP...')
resp = requests.post(f'{base}/send-otp', json={'phone': '9876543210', 'name': 'Test'})
print('send status', resp.status_code)
print(resp.text)
if resp.status_code == 200:
    data = resp.json()
    otp = data.get('dev_otp')
    if otp:
        print('Received dev_otp', otp)
        resp2 = requests.post(f'{base}/verify-otp', json={'phone': '9876543210', 'otp': otp, 'name': 'Test'})
        print('verify status', resp2.status_code)
        print(resp2.text)
    else:
        print('No dev_otp returned; SMS should have been sent.')

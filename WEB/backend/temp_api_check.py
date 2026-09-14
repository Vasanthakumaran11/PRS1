import requests

base = 'http://127.0.0.1:8000'

r = requests.get(base + '/products')
print('products status', r.status_code)
ps = r.json()
print('products count', len(ps))
first = ps[0] if ps else {}
print('first productId', first.get('productId'))
print('first product keys', sorted(first.keys()) if first else 'none')

if first:
    pid = first.get('productId')
    r2 = requests.get(f'{base}/product/{pid}')
    print('/product status', r2.status_code)
    if r2.status_code == 200:
        print('/product name', r2.json().get('name'))
    else:
        print('/product error', r2.text)
else:
    print('no product id to query')

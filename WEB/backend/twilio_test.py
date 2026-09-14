from config import MSG91_AUTH_KEY, MSG91_TEMPLATE_ID
from twilio.rest import Client

print('TWILIO_ACCOUNT_SID=', TWILIO_ACCOUNT_SID)
print('TWILIO_AUTH_TOKEN=', 'set' if TWILIO_AUTH_TOKEN else 'unset')
print('TWILIO_FROM_NUMBER=', TWILIO_FROM_NUMBER)
try:
    client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    print('Client created successfully')
    print('Attempting to fetch account info...')
    account = client.api.accounts(TWILIO_ACCOUNT_SID).fetch()
    print('Account status:', account.status)
    print('Account friendly name:', account.friendly_name)
    numbers = client.incoming_phone_numbers.list(limit=5)
    print('incoming numbers count', len(numbers))
    for n in numbers:
        print('number', n.phone_number, n.friendly_name)
except Exception as e:
    import traceback
    traceback.print_exc()

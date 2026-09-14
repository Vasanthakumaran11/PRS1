from config import TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, TWILIO_FROM_NUMBER
from twilio.rest import Client

print('TWILIO_ACCOUNT_SID=', TWILIO_ACCOUNT_SID)
print('TWILIO_API_KEY_SID=', TWILIO_API_KEY_SID)
print('TWILIO_API_KEY_SECRET=', 'set' if TWILIO_API_KEY_SECRET else 'unset')
print('TWILIO_FROM_NUMBER=', TWILIO_FROM_NUMBER)
try:
    client = Client(TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, TWILIO_ACCOUNT_SID)
    print('Client created successfully')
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

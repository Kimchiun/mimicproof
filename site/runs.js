// Written by tools/record.ts from real runs. Do not edit.
window.MIMICPROOF_RUNS = {
 "recorded": "2026-12-26",
 "chrome": "159",
 "runs": {
  "ok": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (688ms)\n  PASS  Type into Email ← test@example.com (206ms)\n  PASS  Type into Password ← (hidden value) (47ms)\n  PASS  Tap Log in (22ms)\n  PASS  Check Products: visible (8ms)\n  PASS  Tap Banana (80ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (19ms)\n  PASS  Type into Recipient ← Alex Kim (14ms)\n  PASS  Type into Address ← 1 Main Street (21ms)\n  PASS  Tap Leave at the door (22ms)\n  PASS  Check checkbox Leave at the door: checked (494ms)\n  PASS  Tap Pay (33ms)\n  PASS  Check Your order is complete: visible (2ms)\n\n1 test: 1 passed, 0 failed\nReport: mimicproof-report\\1226-0913.html",
   "stops": [
    {
     "ms": 688,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 275,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 8,
     "title": "Check Products: visible",
     "shot": "eaffb8ebb7.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 80,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 19,
     "title": "Tap Order",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 14,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "0ad812d67b.webp",
     "ring": [
      4.2,
      14.9,
      91.7,
      7.9
     ]
    },
    {
     "ms": 21,
     "title": "Type into Address ← 1 Main Street",
     "shot": "294eb4ef08.webp",
     "ring": [
      4.2,
      29.6,
      91.7,
      7.9
     ]
    },
    {
     "ms": 22,
     "title": "Tap Leave at the door",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      39.9,
      91.7,
      5.1
     ]
    },
    {
     "ms": 494,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      40.6,
      4.2,
      3.6
     ]
    },
    {
     "ms": 33,
     "title": "Tap Pay",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      73.3,
      91.7,
      9.1
     ]
    },
    {
     "ms": 2,
     "title": "Check Your order is complete: visible",
     "shot": "done.webp",
     "ring": [
      4.2,
      24.8,
      91.7,
      6
     ]
    }
   ]
  },
  "login-noop": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (799ms)\n  PASS  Type into Email ← test@example.com (130ms)\n  PASS  Type into Password ← (hidden value) (116ms)\n  PASS  Tap Log in (49ms)\n  FAIL  Check Products: visible (10007ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Buttons and links on the screen: \"Log in\"\n      Text fields on the screen: \"Email\", \"Password\"\n      Last tapped: button id=\"login\" name=\"Log in\" (420,420 440x51). The text on the screen is now the same as before\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Buttons and links on the screen: \"Log in\"\n  Text fields on the screen: \"Email\", \"Password\"\n  Last tapped: button id=\"login\" name=\"Log in\" (420,420 440x51). The text on the screen is now the same as before\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 799,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 295,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10007,
     "title": "Check Products: visible",
     "shot": "68e35a4e17.webp"
    }
   ]
  },
  "login-reject": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (805ms)\n  PASS  Type into Email ← test@example.com (141ms)\n  PASS  Type into Password ← (hidden value) (200ms)\n  PASS  Tap Log in (26ms)\n  FAIL  Check Products: visible (10007ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Buttons and links on the screen: \"Log in\"\n      Text fields on the screen: \"Email\", \"Password\"\n      Text that appeared after the last tap: \"Wrong email or password\"\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Buttons and links on the screen: \"Log in\"\n  Text fields on the screen: \"Email\", \"Password\"\n  Text that appeared after the last tap: \"Wrong email or password\"\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 805,
     "title": "Open the app",
     "shot": "95ef806552.webp"
    },
    {
     "ms": 367,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10007,
     "title": "Check Products: visible",
     "shot": "10f6c8fdf3.webp",
     "ring": [
      4.2,
      86.4,
      91.7,
      7.3
     ]
    }
   ]
  },
  "list-empty": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (883ms)\n  PASS  Type into Email ← test@example.com (138ms)\n  PASS  Type into Password ← (hidden value) (138ms)\n  PASS  Tap Log in (57ms)\n  PASS  Check Products: visible (14ms)\n  FAIL  Tap Banana (10014ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\"\n      Text fields on the screen: \"Search\"\n      Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 1 more\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\"\n  Text fields on the screen: \"Search\"\n  Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 1 more\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 883,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 333,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 14,
     "title": "Check Products: visible",
     "shot": "bfb47bf533.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 10014,
     "title": "Tap Banana",
     "shot": "bfb47bf533.webp"
    }
   ]
  },
  "list-missing": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (774ms)\n  PASS  Type into Email ← test@example.com (265ms)\n  PASS  Type into Password ← (hidden value) (70ms)\n  PASS  Tap Log in (32ms)\n  PASS  Check Products: visible (10ms)\n  FAIL  Tap Banana (10012ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Apple $3.00 Gala, bag of 6\", \"Grapes $8.00 Black seedless, 1 kg\", \"Orange $5.20 Navel, net of 5\", \"Lemon $2.80 Unwaxed, pack of 4\" and 1 more\n      Text fields on the screen: \"Search\"\n      Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 16 more\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Apple $3.00 Gala, bag of 6\", \"Grapes $8.00 Black seedless, 1 kg\", \"Orange $5.20 Navel, net of 5\", \"Lemon $2.80 Unwaxed, pack of 4\" and 1 more\n  Text fields on the screen: \"Search\"\n  Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 16 more\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 774,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 367,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10,
     "title": "Check Products: visible",
     "shot": "6ff3245d7d.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 10012,
     "title": "Tap Banana",
     "shot": "b37c005cdc.webp"
    }
   ]
  },
  "price-wrong": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (768ms)\n  PASS  Type into Email ← test@example.com (122ms)\n  PASS  Type into Password ← (hidden value) (123ms)\n  PASS  Tap Log in (94ms)\n  PASS  Check Products: visible (11ms)\n  PASS  Tap Banana (125ms)\n  FAIL  Check price: text \"$4.50\" (10014ms)\n\n    Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n      Text that appeared after the last tap: \"All fruit\", \"Grown in\", \"Ecuador\", \"Delivery\", \"Today, 6 to 8 pm\" and 1 more\n      Text in which only a number has changed since the last tap: \"$45.00\"\n      Waited 10.0s (not what the test expects 10.0s)\n    This step is in order.yaml:8\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n  Text that appeared after the last tap: \"All fruit\", \"Grown in\", \"Ecuador\", \"Delivery\", \"Today, 6 to 8 pm\" and 1 more\n  Text in which only a number has changed since the last tap: \"$45.00\"\n  Waited 10.0s (not what the test expects 10.0s)\nThis step is in order.yaml:8",
   "stops": [
    {
     "ms": 768,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 339,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 11,
     "title": "Check Products: visible",
     "shot": "38198f61ba.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 125,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 10014,
     "title": "Check price: text \"$4.50\"",
     "shot": "877a14de11.webp",
     "ring": [
      79.9,
      59.8,
      15.9,
      6.3
     ]
    }
   ]
  },
  "order-disabled": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (717ms)\n  PASS  Type into Email ← test@example.com (221ms)\n  PASS  Type into Password ← (hidden value) (46ms)\n  PASS  Tap Log in (23ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (23ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  FAIL  Tap Order (10014ms)\n\n    Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (420,492 440x51)\n      Waited 10.0s (the element is disabled 10.0s)\n    This step is in order.yaml:9\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (420,492 440x51)\n  Waited 10.0s (the element is disabled 10.0s)\nThis step is in order.yaml:9",
   "stops": [
    {
     "ms": 717,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 290,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 9,
     "title": "Check Products: visible",
     "shot": "0137ed252e.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 23,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "9e8f7417c2.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 10014,
     "title": "Tap Order",
     "shot": "9e8f7417c2.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    }
   ]
  },
  "pay-missing": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (719ms)\n  PASS  Type into Email ← test@example.com (251ms)\n  PASS  Type into Password ← (hidden value) (45ms)\n  PASS  Tap Log in (23ms)\n  PASS  Check Products: visible (10ms)\n  PASS  Tap Banana (23ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (19ms)\n  PASS  Type into Recipient ← Alex Kim (21ms)\n  PASS  Type into Address ← 1 Main Street (21ms)\n  PASS  Tap Leave at the door (21ms)\n  PASS  Check checkbox Leave at the door: checked (501ms)\n  FAIL  Tap Pay (10017ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Buttons and links on the screen: \"Back\", \"Cancel\"\n      Text fields on the screen: \"Recipient\", \"Address\"\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Buttons and links on the screen: \"Back\", \"Cancel\"\n  Text fields on the screen: \"Recipient\", \"Address\"\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 719,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 319,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10,
     "title": "Check Products: visible",
     "shot": "38198f61ba.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 23,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 19,
     "title": "Tap Order",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 21,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "76dd929242.webp",
     "ring": [
      4.2,
      14.9,
      91.7,
      7.9
     ]
    },
    {
     "ms": 21,
     "title": "Type into Address ← 1 Main Street",
     "shot": "c65e686ef5.webp",
     "ring": [
      4.2,
      29.6,
      91.7,
      7.9
     ]
    },
    {
     "ms": 21,
     "title": "Tap Leave at the door",
     "shot": "644c44b0f1.webp",
     "ring": [
      4.2,
      39.9,
      91.7,
      5.1
     ]
    },
    {
     "ms": 501,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "628364636e.webp",
     "ring": [
      4.2,
      40.6,
      4.2,
      3.6
     ]
    },
    {
     "ms": 10017,
     "title": "Tap Pay",
     "shot": "644c44b0f1.webp"
    }
   ]
  },
  "pay-later": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (772ms)\n  PASS  Type into Email ← test@example.com (228ms)\n  PASS  Type into Password ← (hidden value) (46ms)\n  PASS  Tap Log in (23ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (24ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (19ms)\n  PASS  Type into Recipient ← Alex Kim (21ms)\n  PASS  Type into Address ← 1 Main Street (21ms)\n  PASS  Tap Leave at the door (20ms)\n  PASS  Check checkbox Leave at the door: checked (503ms)\n  FAIL  Tap Pay (10015ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Similar elements:\n        - button name=\"Pay later\" (420,410 440x51)\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Similar elements:\n    - button name=\"Pay later\" (420,410 440x51)\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 772,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 297,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 9,
     "title": "Check Products: visible",
     "shot": "38198f61ba.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 24,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 19,
     "title": "Tap Order",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 21,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "b96905660c.webp",
     "ring": [
      4.2,
      14.9,
      91.7,
      7.9
     ]
    },
    {
     "ms": 21,
     "title": "Type into Address ← 1 Main Street",
     "shot": "5675834419.webp",
     "ring": [
      4.2,
      29.6,
      91.7,
      7.9
     ]
    },
    {
     "ms": 20,
     "title": "Tap Leave at the door",
     "shot": "1d112aa33f.webp",
     "ring": [
      4.2,
      39.9,
      91.7,
      5.1
     ]
    },
    {
     "ms": 503,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "1d112aa33f.webp",
     "ring": [
      4.2,
      40.6,
      4.2,
      3.6
     ]
    },
    {
     "ms": 10015,
     "title": "Tap Pay",
     "shot": "1d112aa33f.webp",
     "ring": [
      4.2,
      73.3,
      91.7,
      9.1
     ]
    }
   ]
  },
  "veil-stuck": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (723ms)\n  PASS  Type into Email ← test@example.com (237ms)\n  PASS  Type into Password ← (hidden value) (45ms)\n  PASS  Tap Log in (24ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (79ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (20ms)\n  FAIL  Type into Recipient (10018ms)\n\n    Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (420,83 440x44)\n      In the way: \"Loading\" <div id=\"veil\">\n      Waited 10.0s (another element is in the way 10.0s)\n    This step is in order.yaml:10\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0913.html",
   "why": "Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (420,83 440x44)\n  In the way: \"Loading\" <div id=\"veil\">\n  Waited 10.0s (another element is in the way 10.0s)\nThis step is in order.yaml:10",
   "stops": [
    {
     "ms": 723,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 306,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 9,
     "title": "Check Products: visible",
     "shot": "38198f61ba.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 79,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 20,
     "title": "Tap Order",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10018,
     "title": "Type into Recipient",
     "shot": "67fa419224.webp",
     "ring": [
      4.2,
      14.9,
      91.7,
      7.9
     ]
    }
   ]
  },
  "crash": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (829ms)\n  PASS  Type into Email ← test@example.com (298ms)\n  PASS  Type into Password ← (hidden value) (51ms)\n  PASS  Tap Log in (27ms)\n  PASS  Check Products: visible (11ms)\n  PASS  Tap Banana (97ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (19ms)\n  PASS  Type into Recipient ← Alex Kim (21ms)\n  PASS  Type into Address ← 1 Main Street (21ms)\n  PASS  Tap Leave at the door (20ms)\n  PASS  Check checkbox Leave at the door: checked (503ms)\n  PASS  Tap Pay (24ms)\n  FAIL  Check Your order is complete: visible (10007ms)\n\n    Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n      The screen is blank: there is no text, picture or button on it\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:15\n\n  LOG   [app] Uncaught exception: Payment module not found\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0914.html",
   "why": "Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n  The screen is blank: there is no text, picture or button on it\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:15",
   "stops": [
    {
     "ms": 829,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 376,
     "title": "Log in",
     "shot": "a38b6e1e28.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 11,
     "title": "Check Products: visible",
     "shot": "38198f61ba.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 97,
     "title": "Tap Banana",
     "shot": "38198f61ba.webp",
     "ring": [
      51.5,
      35.9,
      44.4,
      34.6
     ]
    },
    {
     "ms": 2,
     "title": "Check price: text \"$4.50\"",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 19,
     "title": "Tap Order",
     "shot": "ee9d42b8b8.webp",
     "ring": [
      4.2,
      87.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 21,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "0ad812d67b.webp",
     "ring": [
      4.2,
      14.9,
      91.7,
      7.9
     ]
    },
    {
     "ms": 21,
     "title": "Type into Address ← 1 Main Street",
     "shot": "294eb4ef08.webp",
     "ring": [
      4.2,
      29.6,
      91.7,
      7.9
     ]
    },
    {
     "ms": 20,
     "title": "Tap Leave at the door",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      39.9,
      91.7,
      5.1
     ]
    },
    {
     "ms": 503,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      40.6,
      4.2,
      3.6
     ]
    },
    {
     "ms": 24,
     "title": "Tap Pay",
     "shot": "c2b882a0b6.webp",
     "ring": [
      4.2,
      73.3,
      91.7,
      9.1
     ]
    },
    {
     "ms": 10007,
     "title": "Check Your order is complete: visible",
     "shot": "fa0b7bc9a4.webp"
    }
   ]
  }
 },
 "others": {
  "slow": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (943ms)\n  PASS  Type into Email ← test@example.com (28ms)\n  PASS  Type into Password ← (hidden value) (20ms)\n  PASS  Tap Log in (21ms)\n  PASS  Check Products: visible (810ms)\n  PASS  Tap Banana (807ms)\n  PASS  Check price: text \"$4.50\" (807ms)\n  PASS  Tap Order (812ms)\n  PASS  Type into Recipient ← Alex Kim (1618ms)\n  PASS  Type into Address ← 1 Main Street (21ms)\n  PASS  Tap Leave at the door (21ms)\n  PASS  Check checkbox Leave at the door: checked (507ms)\n  PASS  Tap Pay (21ms)\n  PASS  Check Your order is complete: visible (801ms)\n\n1 test: 1 passed, 0 failed\nReport: mimicproof-report\\1226-0913.html"
  },
  "seen": {
   "out": "[web] seen\n  PASS  Open the app (926ms)\n  PASS  Check Your order is complete: visible (10ms)\n\n1 test: 1 passed, 0 failed\nReport: mimicproof-report\\1226-0914.html",
   "shot": "seen.webp"
  },
  "transparent": {
   "out": "[web] transparent\n  PASS  Open the app (994ms)\n  FAIL  Check Your order is complete: visible (10013ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - transparent\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\transparent-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0914.html",
   "shot": "transparent.webp"
  },
  "cut": {
   "out": "[web] cut\n  PASS  Open the app (768ms)\n  FAIL  Check Your order is complete: visible (10013ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - cut off, or somewhere no scrolling can reach\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cut-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0914.html",
   "shot": "cut.webp"
  },
  "look": {
   "out": "shop  http://127.0.0.1:59257/\nThe screen right after opening the app, without any saved data or login.\n5 elements, from top to bottom.\nCopy the lines you need into your test, under \"steps:\". Each line was tried on this screen and finds exactly that element.\nThe part after # at the end of a line is only a note. It can stay in the test.\n\n  - expect: { visible: Corner Grocer }  # heading\n  - expect: { visible: \"Fresh groceries, at your door by tonight\" }  # text\n  - type: { into: Email, text: \"\" }     # field\n  - type: { into: Password, text: \"\" }  # password field\n  - tap: Log in                         # button\n\n* Write what to type between the quotes of text: \"\".\n* For a password, write env: MY_PASSWORD instead of text: \"\", so that it is not in the file. MY_PASSWORD is an environment variable that you set before running.\n* To see a later screen, such as the one after logging in, write the steps to it in a test file: npx mimicproof look shop --flow login.yaml"
  },
  "covered": {
   "out": "[web] covered\n  PASS  Open the app (705ms)\n  FAIL  Check Your order is complete: visible (10013ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - completely covered\n      Covered by: \"Loading\" <div class=\"veil\">\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\covered-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0914.html",
   "shot": "covered.webp"
  },
  "cart": {
   "out": "[web] cart\n  PASS  Open the app (721ms)\n  FAIL  Tap Remove (10013ms)\n\n    Tap text=\"Remove\": more than one element matches. 2 candidates:\n        - button name=\"Remove\" (772,72 88x38)\n        - button name=\"Remove\" (772,141 88x38)\n      To say which one, add a text from its row: { text: Remove, row: Apple }\n      Waited 10.0s (more than one element matches 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cart-web.png\n\n1 test: 0 passed, 1 failed\nReport: mimicproof-report\\1226-0914.html",
   "shot": "cart.webp"
  }
 }
};

// Written by tools/record.ts from real runs. Do not edit.
window.MIMICPROOF_RUNS = {
 "recorded": "2026-12-25",
 "chrome": "159",
 "runs": {
  "ok": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (731ms)\n  PASS  Type into Email ← test@example.com (347ms)\n  PASS  Type into Password ← (hidden value) (217ms)\n  PASS  Tap Log in (126ms)\n  PASS  Check Products: visible (7ms)\n  PASS  Tap Banana (171ms)\n  PASS  Check price: text \"$4.50\" (2ms)\n  PASS  Tap Order (26ms)\n  PASS  Type into Recipient ← Alex Kim (27ms)\n  PASS  Type into Address ← 1 Main Street (20ms)\n  PASS  Tap Leave at the door (21ms)\n  PASS  Check checkbox Leave at the door: checked (2ms)\n  PASS  Tap Pay (25ms)\n  PASS  Check Your order is complete: visible (2ms)\n\n1 test: 1 passed, 0 failed",
   "stops": [
    {
     "ms": 731,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 690,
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
     "ms": 7,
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
     "ms": 171,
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
     "ms": 26,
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
     "ms": 27,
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
     "ms": 20,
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
     "ms": 21,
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
     "ms": 2,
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
     "ms": 25,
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1869ms)\n  PASS  Type into Email ← test@example.com (319ms)\n  PASS  Type into Password ← (hidden value) (361ms)\n  PASS  Tap Log in (244ms)\n  FAIL  Check Products: visible (10047ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Last tapped: button id=\"login\" name=\"Log in\" (420,420 440x51). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Last tapped: button id=\"login\" name=\"Log in\" (420,420 440x51). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 1869,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 924,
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
     "ms": 10047,
     "title": "Check Products: visible",
     "shot": "68e35a4e17.webp"
    }
   ]
  },
  "login-reject": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2882ms)\n  PASS  Type into Email ← test@example.com (383ms)\n  PASS  Type into Password ← (hidden value) (178ms)\n  PASS  Tap Log in (146ms)\n  FAIL  Check Products: visible (10032ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Text that appeared after the last tap: \"Wrong email or password\"\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Text that appeared after the last tap: \"Wrong email or password\"\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 2882,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 707,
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
     "ms": 10032,
     "title": "Check Products: visible",
     "shot": "7be5ba91e6.webp",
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2907ms)\n  PASS  Type into Email ← test@example.com (464ms)\n  PASS  Type into Password ← (hidden value) (250ms)\n  PASS  Tap Log in (177ms)\n  PASS  Check Products: visible (23ms)\n  FAIL  Tap Banana (10016ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\"\n      Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 1 more\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\"\n  Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 1 more\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 2907,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 891,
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
     "ms": 23,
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
     "ms": 10016,
     "title": "Tap Banana",
     "shot": "bfb47bf533.webp"
    }
   ]
  },
  "list-missing": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2911ms)\n  PASS  Type into Email ← test@example.com (130ms)\n  PASS  Type into Password ← (hidden value) (118ms)\n  PASS  Tap Log in (249ms)\n  PASS  Check Products: visible (9ms)\n  FAIL  Tap Banana (10026ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Apple $3.00 Gala, bag of 6\", \"Grapes $8.00 Black seedless, 1 kg\", \"Orange $5.20 Navel, net of 5\", \"Lemon $2.80 Unwaxed, pack of 4\" and 1 more\n      Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 16 more\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  Buttons and links on the screen: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Apple $3.00 Gala, bag of 6\", \"Grapes $8.00 Black seedless, 1 kg\", \"Orange $5.20 Navel, net of 5\", \"Lemon $2.80 Unwaxed, pack of 4\" and 1 more\n  Text that appeared after the last tap: \"All\", \"Citrus\", \"Tropical\", \"Local\", \"Products\" and 16 more\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 2911,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 497,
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
     "shot": "b37c005cdc.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 10026,
     "title": "Tap Banana",
     "shot": "6ff3245d7d.webp"
    }
   ]
  },
  "price-wrong": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2518ms)\n  PASS  Type into Email ← test@example.com (393ms)\n  PASS  Type into Password ← (hidden value) (234ms)\n  PASS  Tap Log in (371ms)\n  PASS  Check Products: visible (35ms)\n  PASS  Tap Banana (97ms)\n  FAIL  Check price: text \"$4.50\" (10023ms)\n\n    Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n      Text that appeared after the last tap: \"All fruit\", \"$45.00\", \"Grown in\", \"Ecuador\", \"Delivery\" and 2 more\n      Waited 10.0s (not what the test expects 10.0s)\n    This step is in order.yaml:8\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n  Text that appeared after the last tap: \"All fruit\", \"$45.00\", \"Grown in\", \"Ecuador\", \"Delivery\" and 2 more\n  Waited 10.0s (not what the test expects 10.0s)\nThis step is in order.yaml:8",
   "stops": [
    {
     "ms": 2518,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 998,
     "title": "Log in",
     "shot": "4a3b9227a8.webp",
     "ring": [
      4.2,
      74.9,
      91.7,
      9.1
     ]
    },
    {
     "ms": 35,
     "title": "Check Products: visible",
     "shot": "df111f0594.webp",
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
     "ms": 10023,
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1456ms)\n  PASS  Type into Email ← test@example.com (393ms)\n  PASS  Type into Password ← (hidden value) (158ms)\n  PASS  Tap Log in (207ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (30ms)\n  PASS  Check price: text \"$4.50\" (6ms)\n  FAIL  Tap Order (10022ms)\n\n    Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (420,492 440x51)\n      Waited 10.0s (the element is disabled 10.0s)\n    This step is in order.yaml:9\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (420,492 440x51)\n  Waited 10.0s (the element is disabled 10.0s)\nThis step is in order.yaml:9",
   "stops": [
    {
     "ms": 1456,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 758,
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
     "shot": "5f8ccae68e.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 30,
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
     "ms": 6,
     "title": "Check price: text \"$4.50\"",
     "shot": "f069a97241.webp",
     "ring": [
      82.8,
      59.8,
      13,
      6.3
     ]
    },
    {
     "ms": 10022,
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1247ms)\n  PASS  Type into Email ← test@example.com (487ms)\n  PASS  Type into Password ← (hidden value) (180ms)\n  PASS  Tap Log in (211ms)\n  PASS  Check Products: visible (10ms)\n  PASS  Tap Banana (22ms)\n  PASS  Check price: text \"$4.50\" (15ms)\n  PASS  Tap Order (26ms)\n  PASS  Type into Recipient ← Alex Kim (28ms)\n  PASS  Type into Address ← 1 Main Street (28ms)\n  PASS  Tap Leave at the door (26ms)\n  PASS  Check checkbox Leave at the door: checked (5ms)\n  FAIL  Tap Pay (10014ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Buttons and links on the screen: \"Back\", \"Cancel\"\n      Last tapped: text name=\"Leave at the door\" (420,223 440x28). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Buttons and links on the screen: \"Back\", \"Cancel\"\n  Last tapped: text name=\"Leave at the door\" (420,223 440x28). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 1247,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 878,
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
     "ms": 22,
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
     "ms": 15,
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
     "ms": 26,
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
     "ms": 28,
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
     "ms": 28,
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
     "ms": 26,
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
     "ms": 5,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "644c44b0f1.webp",
     "ring": [
      4.2,
      40.6,
      4.2,
      3.6
     ]
    },
    {
     "ms": 10014,
     "title": "Tap Pay",
     "shot": "644c44b0f1.webp"
    }
   ]
  },
  "pay-later": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1739ms)\n  PASS  Type into Email ← test@example.com (289ms)\n  PASS  Type into Password ← (hidden value) (91ms)\n  PASS  Tap Log in (53ms)\n  PASS  Check Products: visible (10ms)\n  PASS  Tap Banana (33ms)\n  PASS  Check price: text \"$4.50\" (4ms)\n  PASS  Tap Order (25ms)\n  PASS  Type into Recipient ← Alex Kim (27ms)\n  PASS  Type into Address ← 1 Main Street (27ms)\n  PASS  Tap Leave at the door (21ms)\n  PASS  Check checkbox Leave at the door: checked (4ms)\n  FAIL  Tap Pay (10039ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Similar elements:\n        - button name=\"Pay later\" (420,410 440x51)\n      Last tapped: text name=\"Leave at the door\" (420,223 440x28). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Similar elements:\n    - button name=\"Pay later\" (420,410 440x51)\n  Last tapped: text name=\"Leave at the door\" (420,223 440x28). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 1739,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 433,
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
     "shot": "9cb622e0f4.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 33,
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
     "ms": 4,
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
     "ms": 25,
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
     "ms": 27,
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
     "ms": 27,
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
     "ms": 21,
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
     "ms": 4,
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
     "ms": 10039,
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2108ms)\n  PASS  Type into Email ← test@example.com (329ms)\n  PASS  Type into Password ← (hidden value) (314ms)\n  PASS  Tap Log in (103ms)\n  PASS  Check Products: visible (8ms)\n  PASS  Tap Banana (23ms)\n  PASS  Check price: text \"$4.50\" (3ms)\n  PASS  Tap Order (26ms)\n  FAIL  Type into Recipient (10160ms)\n\n    Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (420,83 440x44)\n      In the way: \"Loading\" <div id=\"veil\">\n      Waited 10.2s (another element is in the way 10.2s)\n    This step is in order.yaml:10\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (420,83 440x44)\n  In the way: \"Loading\" <div id=\"veil\">\n  Waited 10.2s (another element is in the way 10.2s)\nThis step is in order.yaml:10",
   "stops": [
    {
     "ms": 2108,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 746,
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
     "shot": "5f8ccae68e.webp",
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
     "ms": 3,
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
     "ms": 26,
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
     "ms": 10160,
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
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2255ms)\n  PASS  Type into Email ← test@example.com (210ms)\n  PASS  Type into Password ← (hidden value) (41ms)\n  PASS  Tap Log in (87ms)\n  PASS  Check Products: visible (10ms)\n  PASS  Tap Banana (191ms)\n  PASS  Check price: text \"$4.50\" (7ms)\n  PASS  Tap Order (41ms)\n  PASS  Type into Recipient ← Alex Kim (34ms)\n  PASS  Type into Address ← 1 Main Street (33ms)\n  PASS  Tap Leave at the door (32ms)\n  PASS  Check checkbox Leave at the door: checked (5ms)\n  PASS  Tap Pay (27ms)\n  FAIL  Check Your order is complete: visible (10044ms)\n\n    Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n      The screen is blank: there is no text, picture or button on it\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:15\n\n  LOG   [app] Uncaught exception: Payment module not found\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n  The screen is blank: there is no text, picture or button on it\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:15",
   "stops": [
    {
     "ms": 2255,
     "title": "Open the app",
     "shot": "1e24d0148b.webp"
    },
    {
     "ms": 338,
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
     "shot": "bdded02436.webp",
     "ring": [
      4.2,
      28.2,
      21,
      5.4
     ]
    },
    {
     "ms": 191,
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
     "ms": 7,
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
     "ms": 41,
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
     "ms": 34,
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
     "ms": 33,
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
     "ms": 32,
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
     "ms": 5,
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
     "ms": 27,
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
     "ms": 10044,
     "title": "Check Your order is complete: visible",
     "shot": "fa0b7bc9a4.webp"
    }
   ]
  }
 },
 "others": {
  "slow": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1260ms)\n  PASS  Type into Email ← test@example.com (27ms)\n  PASS  Type into Password ← (hidden value) (37ms)\n  PASS  Tap Log in (60ms)\n  PASS  Check Products: visible (1068ms)\n  PASS  Tap Banana (576ms)\n  PASS  Check price: text \"$4.50\" (1080ms)\n  PASS  Tap Order (1060ms)\n  PASS  Type into Recipient ← Alex Kim (1529ms)\n  PASS  Type into Address ← 1 Main Street (58ms)\n  PASS  Tap Leave at the door (36ms)\n  PASS  Check checkbox Leave at the door: checked (4ms)\n  PASS  Tap Pay (48ms)\n  PASS  Check Your order is complete: visible (1001ms)\n\n1 test: 1 passed, 0 failed"
  },
  "seen": {
   "out": "[web] seen\n  PASS  Open the app (1685ms)\n  PASS  Check Your order is complete: visible (19ms)\n\n1 test: 1 passed, 0 failed",
   "shot": "seen.webp"
  },
  "cut": {
   "out": "[web] cut\n  PASS  Open the app (1928ms)\n  FAIL  Check Your order is complete: visible (10087ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - cut off, or somewhere no scrolling can reach\n      Waited 10.1s (the element is not visible 10.1s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cut-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "cut.webp"
  },
  "transparent": {
   "out": "[web] transparent\n  PASS  Open the app (5158ms)\n  FAIL  Check Your order is complete: visible (10081ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - transparent\n      Waited 10.1s (the element is not visible 10.1s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\transparent-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "transparent.webp"
  },
  "covered": {
   "out": "[web] covered\n  PASS  Open the app (1808ms)\n  FAIL  Check Your order is complete: visible (10181ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (420,20 440x30) - completely covered\n      Covered by: \"Loading\" <div class=\"veil\">\n      Waited 10.2s (the element is not visible 10.2s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\covered-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "covered.webp"
  },
  "cart": {
   "out": "[web] cart\n  PASS  Open the app (1834ms)\n  FAIL  Tap Remove (10110ms)\n\n    Tap text=\"Remove\": more than one element matches. 2 candidates:\n        - button name=\"Remove\" (772,72 88x38)\n        - button name=\"Remove\" (772,141 88x38)\n      Waited 10.1s (more than one element matches 10.1s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cart-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "cart.webp"
  }
 }
};

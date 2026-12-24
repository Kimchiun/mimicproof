// Written by tools/record.ts from real runs. Do not edit.
window.MIMICPROOF_RUNS = {
 "recorded": "2026-12-24",
 "chrome": "159",
 "runs": {
  "ok": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (792ms)\n  PASS  Type into Email ← test@example.com (284ms)\n  PASS  Type into Password ← (hidden value) (220ms)\n  PASS  Tap Log in (144ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (65ms)\n  PASS  Check price: text \"$4.50\" (3ms)\n  PASS  Tap Order (24ms)\n  PASS  Type into Recipient ← Alex Kim (28ms)\n  PASS  Type into Address ← 1 Main Street (34ms)\n  PASS  Tap Leave at the door (29ms)\n  PASS  Check checkbox Leave at the door: checked (6ms)\n  PASS  Tap Pay (55ms)\n  PASS  Check Your order is complete: visible (4ms)\n\n1 test: 1 passed, 0 failed",
   "stops": [
    {
     "ms": 792,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 648,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 9,
     "title": "Check Products: visible",
     "shot": "7fb3df86ca.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 65,
     "title": "Tap Banana",
     "shot": "87a93881f8.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 3,
     "title": "Check price: text \"$4.50\"",
     "shot": "6ac42342cc.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 24,
     "title": "Tap Order",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    },
    {
     "ms": 28,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "6aa6c8588f.webp",
     "ring": [
      5,
      25.3,
      90,
      8.3
     ]
    },
    {
     "ms": 34,
     "title": "Type into Address ← 1 Main Street",
     "shot": "9348fe307e.webp",
     "ring": [
      5,
      41,
      90,
      8.3
     ]
    },
    {
     "ms": 29,
     "title": "Tap Leave at the door",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      51.8,
      90,
      5.4
     ]
    },
    {
     "ms": 6,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      52.7,
      4.2,
      3.6
     ]
    },
    {
     "ms": 55,
     "title": "Tap Pay",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      75.8,
      90,
      9
     ]
    },
    {
     "ms": 4,
     "title": "Check Your order is complete: visible",
     "shot": "done.webp",
     "ring": [
      5,
      67.9,
      90,
      6.2
     ]
    }
   ]
  },
  "login-noop": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1458ms)\n  PASS  Type into Email ← test@example.com (84ms)\n  PASS  Type into Password ← (hidden value) (66ms)\n  PASS  Tap Log in (119ms)\n  FAIL  Check Products: visible (10048ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Last tapped: button id=\"login\" name=\"Log in\" (424,408 432x50). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Last tapped: button id=\"login\" name=\"Log in\" (424,408 432x50). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 1458,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 269,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 10048,
     "title": "Check Products: visible",
     "shot": "120d4aab37.webp"
    }
   ]
  },
  "login-reject": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1818ms)\n  PASS  Type into Email ← test@example.com (167ms)\n  PASS  Type into Password ← (hidden value) (81ms)\n  PASS  Tap Log in (208ms)\n  FAIL  Check Products: visible (10022ms)\n\n    Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n      Text that appeared after the last tap: \"Wrong email or password\"\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:6\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Products\": the element is not on the screen. Looking for: text=\"Products\"\n  Text that appeared after the last tap: \"Wrong email or password\"\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:6",
   "stops": [
    {
     "ms": 1818,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 456,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 10022,
     "title": "Check Products: visible",
     "shot": "073b28adbc.webp",
     "ring": [
      5,
      84.4,
      90,
      7.6
     ]
    }
   ]
  },
  "list-empty": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1460ms)\n  PASS  Type into Email ← test@example.com (49ms)\n  PASS  Type into Password ← (hidden value) (174ms)\n  PASS  Tap Log in (116ms)\n  PASS  Check Products: visible (16ms)\n  FAIL  Tap Banana (10110ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      There are no buttons or links on the screen\n      Text that appeared after the last tap: \"Products\"\n      Waited 10.1s (the element is not on the screen 10.1s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  There are no buttons or links on the screen\n  Text that appeared after the last tap: \"Products\"\n  Waited 10.1s (the element is not on the screen 10.1s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 1460,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 339,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 16,
     "title": "Check Products: visible",
     "shot": "f739fa07d2.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 10110,
     "title": "Tap Banana",
     "shot": "f739fa07d2.webp"
    }
   ]
  },
  "list-missing": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1735ms)\n  PASS  Type into Email ← test@example.com (225ms)\n  PASS  Type into Password ← (hidden value) (129ms)\n  PASS  Tap Log in (81ms)\n  PASS  Check Products: visible (68ms)\n  FAIL  Tap Banana (10016ms)\n\n    Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n      Buttons and links on the screen: \"Apple $3.00\", \"Grapes $8.00\"\n      Text that appeared after the last tap: \"Products\", \"Apple\", \"$3.00\", \"Grapes\", \"$8.00\"\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:7\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Banana\": the element is not on the screen. Looking for: text=\"Banana\"\n  Buttons and links on the screen: \"Apple $3.00\", \"Grapes $8.00\"\n  Text that appeared after the last tap: \"Products\", \"Apple\", \"$3.00\", \"Grapes\", \"$8.00\"\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:7",
   "stops": [
    {
     "ms": 1735,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 435,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 68,
     "title": "Check Products: visible",
     "shot": "2bf78961af.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 10016,
     "title": "Tap Banana",
     "shot": "dad8dbcc7c.webp"
    }
   ]
  },
  "price-wrong": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1638ms)\n  PASS  Type into Email ← test@example.com (82ms)\n  PASS  Type into Password ← (hidden value) (250ms)\n  PASS  Tap Log in (178ms)\n  PASS  Check Products: visible (11ms)\n  PASS  Tap Banana (86ms)\n  FAIL  Check price: text \"$4.50\" (10017ms)\n\n    Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n      Text that appeared after the last tap: \"$45.00\", \"Order\"\n      Waited 10.0s (not what the test expects 10.0s)\n    This step is in order.yaml:8\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check id=\"price\": not what the test expects. Expected text \"$4.50\", got \"$45.00\"\n  Text that appeared after the last tap: \"$45.00\", \"Order\"\n  Waited 10.0s (not what the test expects 10.0s)\nThis step is in order.yaml:8",
   "stops": [
    {
     "ms": 1638,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 510,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 11,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 86,
     "title": "Tap Banana",
     "shot": "87a93881f8.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 10017,
     "title": "Check price: text \"$4.50\"",
     "shot": "4ba77521e5.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    }
   ]
  },
  "order-disabled": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1571ms)\n  PASS  Type into Email ← test@example.com (169ms)\n  PASS  Type into Password ← (hidden value) (166ms)\n  PASS  Tap Log in (91ms)\n  PASS  Check Products: visible (8ms)\n  PASS  Tap Banana (36ms)\n  PASS  Check price: text \"$4.50\" (8ms)\n  FAIL  Tap Order (10018ms)\n\n    Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (424,476 432x50)\n      Waited 10.0s (the element is disabled 10.0s)\n    This step is in order.yaml:9\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Order\": the element is disabled. button id=\"order\" name=\"Order\" (424,476 432x50)\n  Waited 10.0s (the element is disabled 10.0s)\nThis step is in order.yaml:9",
   "stops": [
    {
     "ms": 1571,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 426,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 8,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 36,
     "title": "Tap Banana",
     "shot": "28a45625ab.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 8,
     "title": "Check price: text \"$4.50\"",
     "shot": "5a337509ae.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 10018,
     "title": "Tap Order",
     "shot": "27d378d13c.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    }
   ]
  },
  "pay-missing": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (2386ms)\n  PASS  Type into Email ← test@example.com (110ms)\n  PASS  Type into Password ← (hidden value) (60ms)\n  PASS  Tap Log in (33ms)\n  PASS  Check Products: visible (12ms)\n  PASS  Tap Banana (36ms)\n  PASS  Check price: text \"$4.50\" (4ms)\n  PASS  Tap Order (31ms)\n  PASS  Type into Recipient ← Alex Kim (34ms)\n  PASS  Type into Address ← 1 Main Street (27ms)\n  PASS  Tap Leave at the door (25ms)\n  PASS  Check checkbox Leave at the door: checked (3ms)\n  FAIL  Tap Pay (10042ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Buttons and links on the screen: \"Cancel\"\n      Last tapped: text name=\"Leave at the door\" (424,290 432x30). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Buttons and links on the screen: \"Cancel\"\n  Last tapped: text name=\"Leave at the door\" (424,290 432x30). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 2386,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 203,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 12,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 36,
     "title": "Tap Banana",
     "shot": "28a45625ab.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 4,
     "title": "Check price: text \"$4.50\"",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 31,
     "title": "Tap Order",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    },
    {
     "ms": 34,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "9d30f9abee.webp",
     "ring": [
      5,
      25.3,
      90,
      8.3
     ]
    },
    {
     "ms": 27,
     "title": "Type into Address ← 1 Main Street",
     "shot": "d028aff794.webp",
     "ring": [
      5,
      41,
      90,
      8.3
     ]
    },
    {
     "ms": 25,
     "title": "Tap Leave at the door",
     "shot": "f7f8b7ba0f.webp",
     "ring": [
      5,
      51.8,
      90,
      5.4
     ]
    },
    {
     "ms": 3,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "f7f8b7ba0f.webp",
     "ring": [
      5,
      52.7,
      4.2,
      3.6
     ]
    },
    {
     "ms": 10042,
     "title": "Tap Pay",
     "shot": "f7f8b7ba0f.webp"
    }
   ]
  },
  "pay-later": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1601ms)\n  PASS  Type into Email ← test@example.com (216ms)\n  PASS  Type into Password ← (hidden value) (98ms)\n  PASS  Tap Log in (157ms)\n  PASS  Check Products: visible (27ms)\n  PASS  Tap Banana (79ms)\n  PASS  Check price: text \"$4.50\" (7ms)\n  PASS  Tap Order (98ms)\n  PASS  Type into Recipient ← Alex Kim (168ms)\n  PASS  Type into Address ← 1 Main Street (59ms)\n  PASS  Tap Leave at the door (23ms)\n  PASS  Check checkbox Leave at the door: checked (7ms)\n  FAIL  Tap Pay (10014ms)\n\n    Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n      Similar elements:\n        - button name=\"Pay later\" (424,424 432x50)\n      Last tapped: text name=\"Leave at the door\" (424,290 432x30). No text on the screen has changed since\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:14\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Tap text=\"Pay\": the element is not on the screen. Looking for: text=\"Pay\"\n  Similar elements:\n    - button name=\"Pay later\" (424,424 432x50)\n  Last tapped: text name=\"Leave at the door\" (424,290 432x30). No text on the screen has changed since\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:14",
   "stops": [
    {
     "ms": 1601,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 471,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 27,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 79,
     "title": "Tap Banana",
     "shot": "28a45625ab.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 7,
     "title": "Check price: text \"$4.50\"",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 98,
     "title": "Tap Order",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    },
    {
     "ms": 168,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "9eb3f112ab.webp",
     "ring": [
      5,
      25.3,
      90,
      8.3
     ]
    },
    {
     "ms": 59,
     "title": "Type into Address ← 1 Main Street",
     "shot": "6377d0f812.webp",
     "ring": [
      5,
      41,
      90,
      8.3
     ]
    },
    {
     "ms": 23,
     "title": "Tap Leave at the door",
     "shot": "c7418ac2e6.webp",
     "ring": [
      5,
      51.8,
      90,
      5.4
     ]
    },
    {
     "ms": 7,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "c7418ac2e6.webp",
     "ring": [
      5,
      52.7,
      4.2,
      3.6
     ]
    },
    {
     "ms": 10014,
     "title": "Tap Pay",
     "shot": "c7418ac2e6.webp",
     "ring": [
      5,
      75.8,
      90,
      9
     ]
    }
   ]
  },
  "veil-stuck": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1535ms)\n  PASS  Type into Email ← test@example.com (194ms)\n  PASS  Type into Password ← (hidden value) (307ms)\n  PASS  Tap Log in (65ms)\n  PASS  Check Products: visible (13ms)\n  PASS  Tap Banana (67ms)\n  PASS  Check price: text \"$4.50\" (8ms)\n  PASS  Tap Order (26ms)\n  FAIL  Type into Recipient (10048ms)\n\n    Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (424,142 432x46)\n      In the way: \"Loading\" <div id=\"veil\">\n      Waited 10.0s (another element is in the way 10.0s)\n    This step is in order.yaml:10\n\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Type into field \"Recipient\": another element is in the way. textbox id=\"recipient\" name=\"Recipient\" (424,142 432x46)\n  In the way: \"Loading\" <div id=\"veil\">\n  Waited 10.0s (another element is in the way 10.0s)\nThis step is in order.yaml:10",
   "stops": [
    {
     "ms": 1535,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 566,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 13,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 67,
     "title": "Tap Banana",
     "shot": "28a45625ab.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 8,
     "title": "Check price: text \"$4.50\"",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 26,
     "title": "Tap Order",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    },
    {
     "ms": 10048,
     "title": "Type into Recipient",
     "shot": "6d2ad9e58b.webp",
     "ring": [
      5,
      25.3,
      90,
      8.3
     ]
    }
   ]
  },
  "crash": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1202ms)\n  PASS  Type into Email ← test@example.com (185ms)\n  PASS  Type into Password ← (hidden value) (335ms)\n  PASS  Tap Log in (31ms)\n  PASS  Check Products: visible (9ms)\n  PASS  Tap Banana (60ms)\n  PASS  Check price: text \"$4.50\" (4ms)\n  PASS  Tap Order (22ms)\n  PASS  Type into Recipient ← Alex Kim (34ms)\n  PASS  Type into Address ← 1 Main Street (28ms)\n  PASS  Tap Leave at the door (27ms)\n  PASS  Check checkbox Leave at the door: checked (3ms)\n  PASS  Tap Pay (23ms)\n  FAIL  Check Your order is complete: visible (10022ms)\n\n    Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n      The screen is blank: there is no text, picture or button on it\n      Waited 10.0s (the element is not on the screen 10.0s)\n    This step is in order.yaml:15\n\n  LOG   [app] Uncaught exception: Payment module not found\n  Screenshot: .mimicproof\\A-customer-can-order-a-banana-web.png\n\n1 test: 0 passed, 1 failed",
   "why": "Check text=\"Your order is complete\": the element is not on the screen. Looking for: text=\"Your order is complete\"\n  The screen is blank: there is no text, picture or button on it\n  Waited 10.0s (the element is not on the screen 10.0s)\nThis step is in order.yaml:15",
   "stops": [
    {
     "ms": 1202,
     "title": "Open the app",
     "shot": "abbbd481b8.webp"
    },
    {
     "ms": 551,
     "title": "Log in",
     "shot": "794bbc7105.webp",
     "ring": [
      5,
      72.9,
      90,
      9
     ]
    },
    {
     "ms": 9,
     "title": "Check Products: visible",
     "shot": "28a45625ab.webp",
     "ring": [
      5,
      11.8,
      90,
      6.2
     ]
    },
    {
     "ms": 60,
     "title": "Tap Banana",
     "shot": "28a45625ab.webp",
     "ring": [
      51.5,
      20.4,
      43.5,
      37.7
     ]
    },
    {
     "ms": 4,
     "title": "Check price: text \"$4.50\"",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      76.5,
      90,
      6
     ]
    },
    {
     "ms": 22,
     "title": "Tap Order",
     "shot": "ba1f9ab36a.webp",
     "ring": [
      5,
      85,
      90,
      9
     ]
    },
    {
     "ms": 34,
     "title": "Type into Recipient ← Alex Kim",
     "shot": "6aa6c8588f.webp",
     "ring": [
      5,
      25.3,
      90,
      8.3
     ]
    },
    {
     "ms": 28,
     "title": "Type into Address ← 1 Main Street",
     "shot": "9348fe307e.webp",
     "ring": [
      5,
      41,
      90,
      8.3
     ]
    },
    {
     "ms": 27,
     "title": "Tap Leave at the door",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      51.8,
      90,
      5.4
     ]
    },
    {
     "ms": 3,
     "title": "Check checkbox Leave at the door: checked",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      52.7,
      4.2,
      3.6
     ]
    },
    {
     "ms": 23,
     "title": "Tap Pay",
     "shot": "80bc07e128.webp",
     "ring": [
      5,
      75.8,
      90,
      9
     ]
    },
    {
     "ms": 10022,
     "title": "Check Your order is complete: visible",
     "shot": "6061efc48a.webp"
    }
   ]
  }
 },
 "others": {
  "slow": {
   "out": "[web] A customer can order a banana\n  PASS  Open the app (1510ms)\n  PASS  Type into Email ← test@example.com (20ms)\n  PASS  Type into Password ← (hidden value) (81ms)\n  PASS  Tap Log in (25ms)\n  PASS  Check Products: visible (804ms)\n  PASS  Tap Banana (804ms)\n  PASS  Check price: text \"$4.50\" (803ms)\n  PASS  Tap Order (813ms)\n  PASS  Type into Recipient ← Alex Kim (1650ms)\n  PASS  Type into Address ← 1 Main Street (32ms)\n  PASS  Tap Leave at the door (21ms)\n  PASS  Check checkbox Leave at the door: checked (2ms)\n  PASS  Tap Pay (17ms)\n  PASS  Check Your order is complete: visible (804ms)\n\n1 test: 1 passed, 0 failed"
  },
  "seen": {
   "out": "[web] seen\n  PASS  Open the app (1416ms)\n  PASS  Check Your order is complete: visible (17ms)\n\n1 test: 1 passed, 0 failed",
   "shot": "seen.webp"
  },
  "transparent": {
   "out": "[web] transparent\n  PASS  Open the app (984ms)\n  FAIL  Check Your order is complete: visible (10014ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (424,24 432x35) - transparent\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\transparent-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "transparent.webp"
  },
  "cut": {
   "out": "[web] cut\n  PASS  Open the app (1795ms)\n  FAIL  Check Your order is complete: visible (10020ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (424,24 432x35) - cut off, or somewhere no scrolling can reach\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cut-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "cut.webp"
  },
  "covered": {
   "out": "[web] covered\n  PASS  Open the app (1743ms)\n  FAIL  Check Your order is complete: visible (10018ms)\n\n    Check text=\"Your order is complete\": the element is not visible. heading name=\"Your order is complete\" (424,24 432x35) - completely covered\n      Covered by: \"Loading\" <div class=\"veil\">\n      Waited 10.0s (the element is not visible 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\covered-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "covered.webp"
  },
  "cart": {
   "out": "[web] cart\n  PASS  Open the app (1857ms)\n  FAIL  Tap Remove (10032ms)\n\n    Tap text=\"Remove\": more than one element matches. 2 candidates:\n        - button name=\"Remove\" (758,91 88x38)\n        - button name=\"Remove\" (758,181 88x38)\n      Waited 10.0s (more than one element matches 10.0s)\n    This step is in x.yaml:5\n\n  Screenshot: .mimicproof\\cart-web.png\n\n1 test: 0 passed, 1 failed",
   "shot": "cart.webp"
  }
 }
};

# **Cards Service**

## Structure

```
cards-game/
├── app/
│   └── main.py
│
├── Cards_img/
│   ├── Earth/
│   │   ├── E1.png
│   │   ├── E2.png
│   │   └── ...
│   │
│   ├── Fire/
│   │   ├── F1.png
│   │   ├── F2.png
│   │   └── ...
│   │
│   └── Water/
│       ├── W1.png
│       ├── W2.png
│       └── ...
│
├── docker-compose.yaml
├── Dockerfile
├── README.md
└── requirements.txt
```

## How to launch the app ?

Go in the directory with docker-compose.yaml and use this command :
```
docker-compose up
```

Wait until the application is built, then you will be able to access it through :
```
https://localhost:8000/
```

Note: in development the service runs using a self-signed certificate (generated at container startup). Browsers will show a warning — you can either add an exception or call the API with a client that skips verification (curl -k).

Security: The service now runs as a non-root system user inside the container:

- user: `cards` (uid=1001)
- group: `cards` (gid=1001)

Files under `/app` and the service `entrypoint.sh` are owned by the `cards` user so the process is run with least privileges. This is applied in the Dockerfile.

To check if everything is working 
```
https://localhost:8000/ready
```
-> if no error everything is good

## How it works ?

This api has 2 endpoints :

- */health*
- */ready*
- */cards*

### */health*
Use to see if the application is running

Return *`{"status":"ok"}`* if the application is running


### */ready*
Use to see if the database is accessible

Return *`{"status":"ready"}`* if everything is working

### */cards*
Use to search cards -> return a .json format

By default */cards* will display every cards

You can filter research with :
- */cards?element=value*   (value in \{EARTH, FIRE and WATER\})
- */cards?powerMin=value*  (value between 1 and 10)
- */cards?powerMax=value*  (value between 1 and 10)

Or directly for a specific card :
- */cards/{card_id}*



## Examples :

### Example 1
**Search :**

*`https://localhost:8000/cards?element=WATER`*

**Return :**

*`{"data":[{"id":"W1","name":"WATER 1","element":"WATER","power":1,"imageUrl":"Cards_img/Water/W1.png","description":"W1.png"},{"id":"W2","name":"WATER 2","element":"WATER","power":2,"imageUrl":"Cards_img/Water/W2.png","description":"W2.png"},{"id":"W3","name":"WATER 3","element":"WATER","power":3,"imageUrl":"Cards_img/Water/W3.png","description":"W3.png"},{"id":"W4","name":"WATER 4","element":"WATER","power":4,"imageUrl":"Cards_img/Water/W4.png","description":"W4.png"},{"id":"W5","name":"WATER 5","element":"WATER","power":5,"imageUrl":"Cards_img/Water/W5.png","description":"W5.png"},{"id":"W6","name":"WATER 6","element":"WATER","power":6,"imageUrl":"Cards_img/Water/W6.png","description":"W6.png"},{"id":"W7","name":"WATER 7","element":"WATER","power":7,"imageUrl":"Cards_img/Water/W7.png","description":"W7.png"},{"id":"W8","name":"WATER 8","element":"WATER","power":8,"imageUrl":"Cards_img/Water/W8.png","description":"W8.png"},{"id":"W9","name":"WATER 9","element":"WATER","power":9,"imageUrl":"Cards_img/Water/W9.png","description":"W9.png"},{"id":"W10","name":"WATER 10","element":"WATER","power":10,"imageUrl":"Cards_img/Water/W10.png","description":"W10.png"}],"meta":{"total":10}}`*



### Example 2
**Search :**

*`https://localhost:8000/cards?powerMin=9*`

**Return :**

*`{"data":[{"id":"W9","name":"WATER 9","element":"WATER","power":9,"imageUrl":"Cards_img/Water/W9.png","description":"W9.png"},{"id":"F9","name":"FIRE 9","element":"FIRE","power":9,"imageUrl":"Cards_img/Fire/F9.png","description":"F9.png"},{"id":"E9","name":"EARTH 9","element":"EARTH","power":9,"imageUrl":"Cards_img/Earth/E9.png","description":"E9.png"},{"id":"W10","name":"WATER 10","element":"WATER","power":10,"imageUrl":"Cards_img/Water/W10.png","description":"W10.png"},{"id":"F10","name":"FIRE 10","element":"FIRE","power":10,"imageUrl":"Cards_img/Fire/F10.png","description":"F10.png"},{"id":"E10","name":"EARTH 10","element":"EARTH","power":10,"imageUrl":"Cards_img/Earth/E10.png","description":"E10.png"}],"meta":{"total":6}}`*



### Example 3
**Search :**

*`https://localhost:8000/cards?element=EARTH&powerMax=1`*

**Return :**

*`{"data":[{"id":"E1","name":"EARTH 1","element":"EARTH","power":1,"imageUrl":"Cards_img/Earth/E1.png","description":"E1.png"}],"meta":{"total":1}}`*



### Example 4
**Search :**

*`https://localhost:8000/cards/F2`*

**Return :**

*`{"id":"F2","name":"FIRE 2","element":"FIRE","power":2,"imageUrl":"Cards_img/Fire/F2.png","description":"F2.png"}`*


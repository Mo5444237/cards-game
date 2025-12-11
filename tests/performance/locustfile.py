import time
import uuid
import requests
import urllib3
from locust import HttpUser, task, between, SequentialTaskSet

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

class DualPlayerScenario(SequentialTaskSet):
    def on_start(self):
        self.client.verify = False
        self.b_session = requests.Session()
        self.b_session.verify = False
        
        self.id_a = str(uuid.uuid4())[:8]
        self.id_b = str(uuid.uuid4())[:8]
        self.email_a = f"a_{self.id_a}@example.com"
        self.email_b = f"b_{self.id_b}@example.com"
        self.password = "Pass123!"

    def get_headers(self, token=None):
        headers = {"Content-Type": "application/json", "Idempotency-Key": str(uuid.uuid4())}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return headers
       
    @task
    def game_flow(self):
        player_a_id, player_b_id = None, None

        player_a_register= self.client.post("/auth/register", json={
            "email": self.email_a, "password": self.password, "displayName": f"PlayerA_{self.id_a}"
        }, headers=self.get_headers())
        player_a_id = player_a_register.json().get("id")

        player_b_register = self.b_session.post(f"{self.client.base_url}/auth/register", json={
            "email": self.email_b, "password": self.password, "displayName": f"PlayerB_{self.id_b}"
        }, headers=self.get_headers())
        player_b_id = player_b_register.json().get("id")
        
        res_a = self.client.post("/auth/token", json={"email": self.email_a, "password": self.password})
        if res_a.status_code != 200: 
            return
        token_a = res_a.json().get("accessToken")
        
        res_b = self.b_session.post(f"{self.client.base_url}/auth/token", json={"email": self.email_b, "password": self.password})
        if res_b.status_code != 200: 
            return
        token_b = res_b.json().get("accessToken")

        self.client.get("/api/cards", params={"limit": 30})

        lobby_res = self.client.post("/api/lobbies", headers=self.get_headers(token_a))
        if lobby_res.status_code != 201: 
            return
        lobby_id = lobby_res.json().get("lobbyId")

        self.b_session.post(f"{self.client.base_url}/api/lobbies/{lobby_id}/join", 
                            headers=self.get_headers(token_b))

        start_res = self.client.post(f"/api/lobbies/{lobby_id}/start", 
                                     headers=self.get_headers(token_a),
                                     name="/api/lobbies/[id]/start")
        
        if start_res.status_code != 200: 
            return
        match_id = start_res.json().get("matchId")

        self.client.post(f"/api/matches/{match_id}/start", headers=self.get_headers(token_a), name="/api/matches/[id]/start")

        self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
        self.b_session.get(f"{self.client.base_url}/api/matches/{match_id}", 
                           headers=self.get_headers(token_b))

        deck_a, deck_b = [], []
        
        start_t = time.time()
        while time.time() - start_t < 60:
            d_res = self.client.get(f"/api/matches/{match_id}/draft", headers=self.get_headers(token_a), name='/api/matches/[id]/draft')
            state = d_res.json()
            
            if state.get("status") != "SUBSET_SELECTION": 
                break

            pool = state.get("pool", [])
            next_player = state.get("nextPlayerId")
            
            avail = [c['id'] for c in pool if c['id'] not in deck_a and c['id'] not in deck_b]
            if not avail: 
                time.sleep(0.2)
                continue
            pick = avail[0]

            if next_player == player_a_id: 
                self.client.post(f"/api/matches/{match_id}/draft/pick", 
                                            json={"cardId": pick}, 
                                            headers=self.get_headers(token_a),
                                            name="/api/matches/[id]/draft/pick")
                deck_a.append(pick)
            elif next_player == player_b_id:
                self.b_session.post(f"{self.client.base_url}/api/matches/{match_id}/draft/pick", 
                                    json={"cardId": pick}, 
                                    headers=self.get_headers(token_b))
                deck_b.append(pick)                
          
            time.sleep(0.2)

        while True:
            m_res = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
            if m_res.json().get("status") == "IN_PROGRESS": 
                break
            if time.time() - start_t > 90: 
                return
            time.sleep(0.2)

        while True:
            if not deck_a or not deck_b: 
                break
            
            match_status = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]").json().get("status")
            if match_status != "IN_PROGRESS": 
                break
            self.client.post(f"/api/matches/{match_id}/play", 
                             json={"cardId": deck_a.pop(0)}, 
                             headers=self.get_headers(token_a),
                             name="/api/matches/[id]/play")
            
            match_status = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]").json().get("status")
            if match_status != "IN_PROGRESS": 
                break
            self.b_session.post(f"{self.client.base_url}/api/matches/{match_id}/play", 
                                json={"cardId": deck_b.pop(0)}, 
                                headers=self.get_headers(token_b))
            time.sleep(0.5)


        self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
        self.b_session.get(f"{self.client.base_url}/api/matches/{match_id}", 
                           headers=self.get_headers(token_b))
                
        self.interrupt()

class WebsiteUser(HttpUser):
    tasks = [DualPlayerScenario]
    wait_time = between(1, 2)
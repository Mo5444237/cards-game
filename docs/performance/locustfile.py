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
       
    def select_card(self, pool, current_deck):
        """
        Selects the best card to satisfy game constraints:
        1. >= 2 FIRE, >= 2 WATER, >= 2 EARTH 
        2. <= 2 cards with power >= 9
        3. <= 4 cards with power >= 8
        4. Sum(power) <= 65 
        """
        if not pool:
            return None

        counts = {"FIRE": 0, "WATER": 0, "EARTH": 0}
        power_ge_9 = 0
        power_ge_8 = 0
        current_sum = 0
        
        for c in current_deck:
            counts[c['element']] += 1
            if c['power'] >= 9: 
                power_ge_9 += 1
            if c['power'] >= 8: 
                power_ge_8 += 1
            current_sum += c['power']

        valid_candidates = []
        for card in pool:
            if card['power'] >= 9 and power_ge_9 >= 2: 
                continue
            if card['power'] >= 8 and power_ge_8 >= 4: 
                continue
            
            cards_needed = 10 - len(current_deck)
            if cards_needed > 0:
                min_remaining_sum = (cards_needed - 1) * 1 
                if current_sum + card['power'] + min_remaining_sum > 65:
                    continue
            
            valid_candidates.append(card)

        if not valid_candidates:
            return min(pool, key=lambda x: x['power'])

        needed_elements = [el for el, count in counts.items() if count < 2]
        
        if needed_elements:
            element_matches = [c for c in valid_candidates if c['element'] in needed_elements]
            if element_matches:
                return min(element_matches, key=lambda x: x['power'])

        return min(valid_candidates, key=lambda x: x['power'])

    @task
    def game_flow(self):
        player_a_id, player_b_id = None, None

        # Register Player A
        player_a_register= self.client.post("/auth/register", json={
            "email": self.email_a, "password": self.password, "displayName": f"PlayerA_{self.id_a}"
        }, headers=self.get_headers())
        player_a_id = player_a_register.json().get("id")

        # Register Player B
        player_b_register = self.b_session.post(f"{self.client.base_url}/auth/register", json={
            "email": self.email_b, "password": self.password, "displayName": f"PlayerB_{self.id_b}"
        }, headers=self.get_headers())
        player_b_id = player_b_register.json().get("id")
        
        # Login Player A
        res_a = self.client.post("/auth/token", json={"email": self.email_a, "password": self.password})
        if res_a.status_code != 200: 
            return
        token_a = res_a.json().get("accessToken")
        
        # Login Player B
        res_b = self.b_session.post(f"{self.client.base_url}/auth/token", json={"email": self.email_b, "password": self.password})
        if res_b.status_code != 200: 
            return
        token_b = res_b.json().get("accessToken")

        # Fetch Cards for both players
        self.client.get("/api/cards", params={"limit": 30})
        self.b_session.get(f"{self.client.base_url}/api/cards", params={"limit": 30})

        # Player A creates lobby
        lobby_res = self.client.post("/api/lobbies", headers=self.get_headers(token_a))
        if lobby_res.status_code != 201: 
            return
        lobby_id = lobby_res.json().get("lobbyId")

        # Player B joins lobby
        self.b_session.post(f"{self.client.base_url}/api/lobbies/{lobby_id}/join", 
                            headers=self.get_headers(token_b))

        # Player A starts the lobby
        start_res = self.client.post(f"/api/lobbies/{lobby_id}/start", 
                                     headers=self.get_headers(token_a),
                                     name="/api/lobbies/[id]/start")
        
        if start_res.status_code != 200: 
            return
        match_id = start_res.json().get("matchId")

        # Player A starts the match
        self.client.post(f"/api/matches/{match_id}/start", headers=self.get_headers(token_a), name="/api/matches/[id]/start")

        # Both players fetch match state
        self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
        self.b_session.get(f"{self.client.base_url}/api/matches/{match_id}", 
                           headers=self.get_headers(token_b))

        deck_a, deck_b = [], []
        
        # Draft phase
        while len(deck_a) < 10 or len(deck_b) < 10:
            d_res = self.client.get(f"/api/matches/{match_id}/draft", headers=self.get_headers(token_a), name='/api/matches/[id]/draft')
            state = d_res.json()

            if state.get("status") != "SUBSET_SELECTION":
                break
            
            pool = state.get("pool", [])
            next_player = state.get("nextPlayerId")
            
            available_cards = [c for c in pool if c['id'] not in deck_a and c['id'] not in deck_b]        

            if next_player == player_a_id: 
                pick = self.select_card(available_cards, deck_a)
                self.client.post(f"/api/matches/{match_id}/draft/pick", 
                                            json={"cardId": pick['id']}, 
                                            headers=self.get_headers(token_a),
                                            name="/api/matches/[id]/draft/pick")
                deck_a.append(pick)
            elif next_player == player_b_id:
                pick = self.select_card(available_cards, deck_b)
                self.b_session.post(f"{self.client.base_url}/api/matches/{match_id}/draft/pick", 
                                    json={"cardId": pick['id']}, 
                                    headers=self.get_headers(token_b))
                deck_b.append(pick)
            else:
                raise Exception("Unknown next player during draft")                          
        
        # Wait for match to be IN_PROGRESS
        while True:
            m_res = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
            if m_res.json().get("status") == "IN_PROGRESS": 
                break           
            time.sleep(0.2)

        # Play phase
        while True:
            if not deck_a or not deck_b: 
                break
            
            match_status = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]").json().get("status")
            if match_status != "IN_PROGRESS": 
                break
            self.client.post(f"/api/matches/{match_id}/play", 
                             json={"cardId": deck_a.pop(0)['id']}, 
                             headers=self.get_headers(token_a),
                             name="/api/matches/[id]/play")
            
            match_status = self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]").json().get("status")
            if match_status != "IN_PROGRESS": 
                break

            self.b_session.post(f"{self.client.base_url}/api/matches/{match_id}/play", 
                                json={"cardId": deck_b.pop(0)['id']}, 
                                headers=self.get_headers(token_b))

        # Final match state fetch
        self.client.get(f"/api/matches/{match_id}", headers=self.get_headers(token_a), name="/api/matches/[id]")
        self.b_session.get(f"{self.client.base_url}/api/matches/{match_id}", 
                           headers=self.get_headers(token_b))

        self.interrupt()

class WebsiteUser(HttpUser):
    tasks = [DualPlayerScenario]
    wait_time = between(1, 2)
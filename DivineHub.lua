-- Divine Hub | PlaceId 81842420270254 | dump 2026-12-14 (ZX dump, 01_INFO_JOGO + C_xx_SCRIPTS)
-- Plain Lua 5.1 syntax on purpose: runs on any executor and syntax-checks outside Roblox.
-- Executor/account risk: Hyperion-era clients ban on detection; use an alt account.
-- Needs executor globals: firetouchinterest, fireproximityprompt (each feature gates itself if missing).
-- RightShift hides/shows the window.

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UIS = game:GetService("UserInputService")
local HttpService = game:GetService("HttpService")
local VirtualUser = game:GetService("VirtualUser")
local LP = Players.LocalPlayer

if getgenv then
	if getgenv().DivineHubUnload then pcall(getgenv().DivineHubUnload) end
end

-- ===================================================================
-- REMOTE TABLE. Every row: name | preferred parent | kind | provenance
-- tier "derived" = call shape read from decompiled client script, not run live.
-- ===================================================================
local REMOTES = {
	-- [ReplicatedStorage.GrabRemotes.GrabBrainrot | place 81842420270254 | dump 2026-12-14 | derived: FireServer("Start", brainrotName, baseName)]
	Grab = { name = "GrabBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.GrabRemotes.SellBrainrot | dump 2026-12-14 | derived: FireServer(brainrotName, baseName)]
	Sell = { name = "SellBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.BrainrotRemotes.PurchaseBrainrot | dump 2026-12-14 | derived: FireServer(BrainrotId string)]
	Purchase = { name = "PurchaseBrainrot", parent = "BrainrotRemotes" },
	-- [ReplicatedStorage.DoRebirth | dump 2026-12-14 | derived: FireServer() no args, GetRebirthInfo:InvokeServer() returns {currentMoney, moneyRequired, maxed, locked}]
	Rebirth = { name = "DoRebirth" },
	RebirthInfo = { name = "GetRebirthInfo" },
	-- [ReplicatedStorage.DailyRewardsRemote | dump 2026-12-14 | derived: InvokeServer("Claim"), InvokeServer("State")]
	Daily = { name = "DailyRewardsRemote" },
	-- [ReplicatedStorage.RedeemCode | dump 2026-12-14 | derived: FireServer(codeText, attemptCounter)]
	Redeem = { name = "RedeemCode" },
	-- [ReplicatedStorage.RequestSpin | dump 2026-12-14 | UNVERIFIED args: FireServer() seen in C_05, ClaimReward needs a server token]
	Spin = { name = "RequestSpin" },
	-- [ReplicatedStorage.BuyIngredient | dump 2026-12-14 | derived: FireServer(ingredientName)]
	BuyIngredient = { name = "BuyIngredient" },
}

local cache = {}
local function getRemote(key)
	local row = REMOTES[key]
	if not row then return nil end
	local hit = cache[key]
	if hit and hit.Parent then return hit end
	for _, d in ipairs(RS:GetDescendants()) do
		if d.Name == row.name and (d:IsA("RemoteEvent") or d:IsA("RemoteFunction")) then
			if not row.parent or (d.Parent and d.Parent.Name == row.parent) then
				cache[key] = d
				return d
			end
		end
	end
	return nil
end

local function fire(key, ...)
	local r = getRemote(key)
	if not r then
		warn("[DivineHub] remote missing, feature gated: " .. key)
		return false, nil
	end
	local args = { ... }
	if r:IsA("RemoteFunction") then
		local ok, res = pcall(function() return r:InvokeServer(unpack(args)) end)
		return ok, res
	end
	local ok = pcall(function() r:FireServer(unpack(args)) end)
	return ok, nil
end

-- ===================================================================
-- CONFIG
-- ===================================================================
local DEFAULTS = {
	autoCollect = false, collectInterval = 2,
	autoBuy = false, buyInterval = 0.4, buyMinEarn = 0,
	autoRebirth = false, rebirthInterval = 5,
	autoDaily = false,
	autoSpin = false, spinInterval = 6,
	autoSteal = false, stealInterval = 0.5, stealMinEarn = 0,
	instantPrompts = false,
	autoBuyIngredient = false, ingredientName = "", ingredientInterval = 1,
	walkSpeed = 16, jumpPower = 50, applySpeed = false,
	infJump = false, noclip = false, antiAfk = true,
	espBrainrot = false,
	redeemText = "", codeList = "",
}
local CFG = {}
for k, v in pairs(DEFAULTS) do CFG[k] = v end

local FILE = "DivineHub_81842420270254.json"
local function saveConfig()
	if not writefile then warn("[DivineHub] writefile missing") return end
	pcall(function() writefile(FILE, HttpService:JSONEncode(CFG)) end)
end
local function loadConfig()
	if not (isfile and readfile) or not isfile(FILE) then return end
	local ok, data = pcall(function() return HttpService:JSONDecode(readfile(FILE)) end)
	if ok and type(data) == "table" then
		for k, v in pairs(data) do
			if DEFAULTS[k] ~= nil and type(v) == type(DEFAULTS[k]) then CFG[k] = v end
		end
	end
end
loadConfig()

-- ===================================================================
-- WORLD HELPERS
-- ===================================================================
local running = true
local conns = {}
local function track(c) conns[#conns + 1] = c return c end

local function hrp()
	local c = LP.Character
	return c and c:FindFirstChild("HumanoidRootPart") or nil
end
local function humanoid()
	local c = LP.Character
	return c and c:FindFirstChildOfClass("Humanoid") or nil
end
local function ownBaseName()
	return LP:GetAttribute("BaseName")
end
local function basesFolder()
	return workspace:FindFirstChild("Bases")
end
local function ownBase()
	local n, b = ownBaseName(), basesFolder()
	if not n or not b then return nil end
	return b:FindFirstChild(n)
end
local function earnOf(inst)
	local cur = inst
	for _ = 1, 4 do
		if not cur then break end
		local e = tonumber(cur:GetAttribute("Earn"))
		if e then return e end
		cur = cur.Parent
	end
	return 0
end

local function touch(part)
	local root = hrp()
	if not (root and firetouchinterest and part and part.Parent) then return false end
	firetouchinterest(root, part, 0)
	firetouchinterest(root, part, 1)
	return true
end

local function press(prompt)
	if not (fireproximityprompt and prompt and prompt.Parent) then return false end
	prompt.HoldDuration = 0
	prompt.RequiresLineOfSight = false
	prompt.MaxActivationDistance = 1000
	fireproximityprompt(prompt)
	return true
end

-- ===================================================================
-- FEATURES
-- ===================================================================
local function doCollect()
	local base = ownBase()
	if not base then return end
	for _, d in ipairs(base:GetDescendants()) do
		if d.Name == "Collect" and d:IsA("BasePart") and d:FindFirstChildOfClass("TouchTransmitter") then
			touch(d)
		end
	end
end

local lastBuy = {}
local function doBuy()
	local now = os.clock()
	for _, m in ipairs(workspace:GetChildren()) do
		if m:IsA("Model") then
			local pp = m:FindFirstChild("PromptPart")
			local prompt = pp and pp:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				local id = m:GetAttribute("BrainrotId") or pp:GetAttribute("BrainrotId") or prompt:GetAttribute("BrainrotId")
				if id ~= nil and tostring(id) ~= "" then
					id = tostring(id)
					local earn = tonumber(m:GetAttribute("Earn")) or tonumber(pp:GetAttribute("Earn")) or 0
					if earn >= CFG.buyMinEarn and now >= (lastBuy[id] or 0) then
						lastBuy[id] = now + 0.25
						fire("Purchase", id)
					end
				end
			end
		end
	end
end

local function doRebirth()
	local ok, info = fire("RebirthInfo")
	if ok and type(info) == "table" then
		if info.maxed == true or info.locked == true then return end
		local have, need = tonumber(info.currentMoney), tonumber(info.moneyRequired)
		if have and need and have < need then return end
	end
	fire("Rebirth")
end

local function doSteal()
	local bases = basesFolder()
	if not bases then return end
	local mine = ownBaseName()
	for _, base in ipairs(bases:GetChildren()) do
		if base.Name ~= mine then
			for _, d in ipairs(base:GetDescendants()) do
				if d:IsA("ProximityPrompt") and d.Name == "StealPrompt" and d.Enabled then
					if earnOf(d) >= CFG.stealMinEarn then
						press(d)
					end
				end
			end
		end
	end
end

local function applyInstantPrompts()
	for _, d in ipairs(workspace:GetDescendants()) do
		if d:IsA("ProximityPrompt") then d.HoldDuration = 0 end
	end
end

-- ESP -------------------------------------------------------------
local espObjects = {}
local function clearEsp()
	for inst, pack in pairs(espObjects) do
		if pack.hl then pack.hl:Destroy() end
		if pack.bb then pack.bb:Destroy() end
		espObjects[inst] = nil
	end
end
local function updateEsp()
	for inst, pack in pairs(espObjects) do
		if not inst.Parent then
			if pack.hl then pack.hl:Destroy() end
			if pack.bb then pack.bb:Destroy() end
			espObjects[inst] = nil
		end
	end
	for _, m in ipairs(workspace:GetChildren()) do
		if m:IsA("Model") and m:FindFirstChild("PromptPart") and not espObjects[m] then
			local hl = Instance.new("Highlight")
			hl.FillTransparency = 0.7
			hl.OutlineColor = Color3.fromRGB(180, 120, 255)
			hl.FillColor = Color3.fromRGB(120, 60, 220)
			hl.Adornee = m
			hl.Parent = m
			local bb = Instance.new("BillboardGui")
			bb.Size = UDim2.fromOffset(160, 36)
			bb.StudsOffset = Vector3.new(0, 4, 0)
			bb.AlwaysOnTop = true
			bb.Adornee = m:FindFirstChild("PromptPart")
			local lbl = Instance.new("TextLabel")
			lbl.Size = UDim2.fromScale(1, 1)
			lbl.BackgroundTransparency = 1
			lbl.TextColor3 = Color3.fromRGB(235, 220, 255)
			lbl.TextStrokeTransparency = 0.4
			lbl.Font = Enum.Font.GothamBold
			lbl.TextSize = 14
			lbl.Text = m.Name .. "  +" .. tostring(m:GetAttribute("Earn") or "?") .. "/s"
			lbl.Parent = bb
			bb.Parent = m:FindFirstChild("PromptPart")
			espObjects[m] = { hl = hl, bb = bb }
		end
	end
end

-- ===================================================================
-- LOOPS
-- ===================================================================
local timers = {}
local function due(key, interval)
	local now = os.clock()
	if now >= (timers[key] or 0) then
		timers[key] = now + math.max(interval, 0.05)
		return true
	end
	return false
end

local dailyDone = false
task.spawn(function()
	while running do
		pcall(function()
			if CFG.autoCollect and due("collect", CFG.collectInterval) then doCollect() end
			if CFG.autoBuy and due("buy", CFG.buyInterval) then doBuy() end
			if CFG.autoRebirth and due("rebirth", CFG.rebirthInterval) then doRebirth() end
			if CFG.autoSteal and due("steal", CFG.stealInterval) then doSteal() end
			if CFG.autoSpin and due("spin", CFG.spinInterval) then fire("Spin") end
			if CFG.autoBuyIngredient and CFG.ingredientName ~= "" and due("ingr", CFG.ingredientInterval) then
				fire("BuyIngredient", CFG.ingredientName)
			end
			if CFG.autoDaily and not dailyDone and due("daily", 30) then
				local ok = fire("Daily", "Claim")
				if ok then dailyDone = true end
			end
			if CFG.espBrainrot and due("esp", 1) then updateEsp() end
			if CFG.instantPrompts and due("prompts", 3) then applyInstantPrompts() end
		end)
		task.wait(0.1)
	end
end)

track(RunService.Stepped:Connect(function()
	local c = LP.Character
	if not c then return end
	if CFG.noclip then
		for _, p in ipairs(c:GetDescendants()) do
			if p:IsA("BasePart") then p.CanCollide = false end
		end
	end
	if CFG.applySpeed then
		local h = humanoid()
		if h then
			h.WalkSpeed = CFG.walkSpeed
			h.UseJumpPower = true
			h.JumpPower = CFG.jumpPower
		end
	end
end))

track(UIS.JumpRequest:Connect(function()
	if CFG.infJump then
		local h = humanoid()
		if h then h:ChangeState(Enum.HumanoidStateType.Jumping) end
	end
end))

track(LP.Idled:Connect(function()
	if CFG.antiAfk then
		pcall(function()
			VirtualUser:CaptureController()
			VirtualUser:ClickButton2(Vector2.new())
		end)
	end
end))

-- ===================================================================
-- UI  (sidebar layout, animated switches, sliders, glow border, minimize)
-- ===================================================================
local TweenService = game:GetService("TweenService")

local COL = {
	bg = Color3.fromRGB(13, 11, 21), side = Color3.fromRGB(18, 15, 30),
	panel = Color3.fromRGB(25, 21, 40), panel2 = Color3.fromRGB(35, 30, 56),
	accent = Color3.fromRGB(160, 100, 255), accent2 = Color3.fromRGB(80, 170, 255),
	text = Color3.fromRGB(238, 234, 252), dim = Color3.fromRGB(142, 134, 175),
	off = Color3.fromRGB(46, 40, 70), good = Color3.fromRGB(110, 230, 170),
}
local W, H, TITLE_H = 400, 292, 34

local function tween(o, t, props)
	local tw = TweenService:Create(o, TweenInfo.new(t, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props)
	tw:Play()
	return tw
end
local function apply(o, props, instant)
	if instant then
		for k, v in pairs(props) do o[k] = v end
	else
		tween(o, 0.15, props)
	end
end
local function corner(o, r)
	local c = Instance.new("UICorner")
	c.CornerRadius = (r == "full") and UDim.new(1, 0) or UDim.new(0, r or 6)
	c.Parent = o
	return c
end
local function stroke(o, col, th, tr)
	local s = Instance.new("UIStroke")
	s.Color = col
	s.Thickness = th or 1
	s.Transparency = tr or 0
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	s.Parent = o
	return s
end
local function gradient(o, c0, c1, rot)
	local g = Instance.new("UIGradient")
	g.Color = ColorSequence.new(c0, c1)
	g.Rotation = rot or 0
	g.Parent = o
	return g
end
local function frame(parent, size, pos, color)
	local f = Instance.new("Frame")
	f.Size = size
	f.Position = pos or UDim2.new()
	f.BackgroundColor3 = color or COL.panel
	f.BorderSizePixel = 0
	f.Parent = parent
	return f
end
local function text(parent, str, size, pos, font, ts, color, align)
	local l = Instance.new("TextLabel")
	l.Size = size
	l.Position = pos or UDim2.new()
	l.BackgroundTransparency = 1
	l.Text = str
	l.Font = font or Enum.Font.Gotham
	l.TextSize = ts or 13
	l.TextColor3 = color or COL.text
	l.TextXAlignment = align or Enum.TextXAlignment.Left
	l.Parent = parent
	return l
end

local gui = Instance.new("ScreenGui")
gui.Name = "DivineHub"
gui.ResetOnSpawn = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
local parentOk = false
if gethui then parentOk = pcall(function() gui.Parent = gethui() end) end
if not parentOk then
	parentOk = pcall(function() gui.Parent = game:GetService("CoreGui") end)
end
if not parentOk then gui.Parent = LP:WaitForChild("PlayerGui") end

local win = frame(gui, UDim2.fromOffset(W, H), UDim2.new(0.5, -W / 2, 0.5, -H / 2), COL.bg)
corner(win, 10)

-- drop shadow (asset may fail to load: purely cosmetic)
local shadow = Instance.new("ImageLabel")
shadow.BackgroundTransparency = 1
shadow.Image = "rbxassetid://6014261993"
shadow.ImageColor3 = Color3.new(0, 0, 0)
shadow.ImageTransparency = 0.45
shadow.ScaleType = Enum.ScaleType.Slice
shadow.SliceCenter = Rect.new(49, 49, 450, 450)
shadow.Size = UDim2.new(1, 44, 1, 44)
shadow.Position = UDim2.fromOffset(-22, -18)
shadow.ZIndex = 0
shadow.Parent = win

-- animated gradient glow border
local glow = stroke(win, Color3.new(1, 1, 1), 1.6, 0.15)
local glowGrad = Instance.new("UIGradient")
glowGrad.Color = ColorSequence.new({
	ColorSequenceKeypoint.new(0, COL.accent),
	ColorSequenceKeypoint.new(0.5, COL.accent2),
	ColorSequenceKeypoint.new(1, COL.accent),
})
glowGrad.Parent = glow
track(RunService.Heartbeat:Connect(function()
	glowGrad.Rotation = (os.clock() * 45) % 360
end))

-- title bar
local titleBar = frame(win, UDim2.new(1, 0, 0, TITLE_H), UDim2.new(), COL.side)
corner(titleBar, 10)
frame(titleBar, UDim2.new(1, 0, 0, 10), UDim2.new(0, 0, 1, -10), COL.side) -- squares the bottom corners
local sep = frame(titleBar, UDim2.new(1, 0, 0, 1), UDim2.new(0, 0, 1, -1), COL.accent)
sep.BackgroundTransparency = 0.6
gradient(sep, COL.accent, COL.accent2, 0)

local dot = frame(titleBar, UDim2.fromOffset(8, 8), UDim2.new(0, 12, 0.5, -4), COL.accent)
corner(dot, "full")
stroke(dot, COL.accent, 3, 0.65)
local title = text(titleBar, "DIVINE HUB", UDim2.fromOffset(110, TITLE_H), UDim2.fromOffset(28, 0), Enum.Font.GothamBlack, 14, Color3.new(1, 1, 1))
gradient(title, COL.accent, COL.accent2, 0)
text(titleBar, "brainrot edition", UDim2.fromOffset(110, TITLE_H), UDim2.fromOffset(122, 1), Enum.Font.Gotham, 11, COL.dim)

local function titleButton(txt, xOff, hoverCol)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(22, 22)
	b.Position = UDim2.new(1, xOff, 0.5, -11)
	b.BackgroundColor3 = COL.panel
	b.Text = txt
	b.TextColor3 = COL.text
	b.Font = Enum.Font.GothamBold
	b.TextSize = 14
	b.AutoButtonColor = false
	b.Parent = titleBar
	corner(b, 6)
	track(b.MouseEnter:Connect(function() tween(b, 0.12, { BackgroundColor3 = hoverCol }) end))
	track(b.MouseLeave:Connect(function() tween(b, 0.12, { BackgroundColor3 = COL.panel }) end))
	return b
end
local closeBtn = titleButton("x", -30, Color3.fromRGB(200, 60, 90))
local minBtn = titleButton("-", -56, COL.panel2)

do -- drag by title bar
	local dragging, startPos, startMouse = false, nil, nil
	track(titleBar.InputBegan:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging, startPos, startMouse = true, win.Position, i.Position
		end
	end))
	track(UIS.InputChanged:Connect(function(i)
		if dragging and (i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch) then
			local d = i.Position - startMouse
			win.Position = UDim2.new(startPos.X.Scale, startPos.X.Offset + d.X, startPos.Y.Scale, startPos.Y.Offset + d.Y)
		end
	end))
	track(UIS.InputEnded:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = false
		end
	end))
end

-- body (hidden while minimized)
local body = frame(win, UDim2.new(1, 0, 1, -TITLE_H), UDim2.fromOffset(0, TITLE_H), COL.bg)
body.BackgroundTransparency = 1

local minimized = false
local function setMinimized(v)
	minimized = v
	minBtn.Text = v and "+" or "-"
	if v then
		body.Visible = false
		tween(win, 0.2, { Size = UDim2.fromOffset(W, TITLE_H) })
	else
		tween(win, 0.2, { Size = UDim2.fromOffset(W, H) })
		task.delay(0.18, function()
			if running and not minimized then body.Visible = true end
		end)
	end
end
track(minBtn.MouseButton1Click:Connect(function() setMinimized(not minimized) end))

track(UIS.InputBegan:Connect(function(i, gp)
	if not gp and i.KeyCode == Enum.KeyCode.RightShift then win.Visible = not win.Visible end
end))

-- sidebar + content + footer
local side = frame(body, UDim2.new(0, 86, 1, -12), UDim2.fromOffset(8, 6), COL.side)
corner(side, 8)
local sideList = Instance.new("UIListLayout")
sideList.Padding = UDim.new(0, 4)
sideList.SortOrder = Enum.SortOrder.LayoutOrder
sideList.Parent = side
local sidePad = Instance.new("UIPadding")
sidePad.PaddingTop = UDim.new(0, 6)
sidePad.PaddingLeft = UDim.new(0, 5)
sidePad.PaddingRight = UDim.new(0, 5)
sidePad.Parent = side

local content = frame(body, UDim2.new(1, -108, 1, -34), UDim2.fromOffset(100, 6), COL.bg)
content.BackgroundTransparency = 1

local footer = frame(body, UDim2.new(1, -108, 0, 20), UDim2.new(0, 100, 1, -24), COL.side)
corner(footer, 6)
local footLeft = text(footer, "RightShift: hide / show", UDim2.new(0.55, 0, 1, 0), UDim2.fromOffset(8, 0), Enum.Font.Gotham, 11, COL.dim)
local footRight = text(footer, "", UDim2.new(0.45, -8, 1, 0), UDim2.new(0.55, 0, 0, 0), Enum.Font.GothamMedium, 11, COL.good, Enum.TextXAlignment.Right)

-- toast
local toast
local function notify(msg)
	if toast then toast:Destroy() end
	local t = frame(body, UDim2.fromOffset(190, 26), UDim2.new(1, 200, 1, -56), COL.panel2)
	t.ZIndex = 20
	corner(t, 6)
	stroke(t, COL.accent, 1, 0.3)
	local l = text(t, msg, UDim2.new(1, -12, 1, 0), UDim2.fromOffset(8, 0), Enum.Font.GothamMedium, 12, COL.text)
	l.ZIndex = 21
	l.TextTruncate = Enum.TextTruncate.AtEnd
	toast = t
	tween(t, 0.25, { Position = UDim2.new(1, -198, 1, -56) })
	task.delay(2.4, function()
		if t and t.Parent then
			tween(t, 0.25, { Position = UDim2.new(1, 200, 1, -56) })
			task.delay(0.3, function() if t then t:Destroy() end end)
		end
	end)
end

-- tabs -------------------------------------------------------------
local pages, tabButtons, refreshers = {}, {}, {}
local orderCounter = 0
local function nextOrder()
	orderCounter = orderCounter + 1
	return orderCounter
end

local function selectTab(name)
	for n, p in pairs(pages) do p.Visible = (n == name) end
	for n, t in pairs(tabButtons) do
		local on = (n == name)
		tween(t.btn, 0.15, { BackgroundColor3 = on and COL.panel2 or COL.side, TextColor3 = on and COL.text or COL.dim })
		tween(t.bar, 0.15, { BackgroundTransparency = on and 0 or 1 })
	end
end

local function newTab(name)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, 0, 0, 28)
	b.BackgroundColor3 = COL.side
	b.Text = "   " .. name
	b.TextXAlignment = Enum.TextXAlignment.Left
	b.TextColor3 = COL.dim
	b.Font = Enum.Font.GothamBold
	b.TextSize = 12
	b.AutoButtonColor = false
	b.LayoutOrder = nextOrder()
	b.Parent = side
	corner(b, 6)
	local bar = frame(b, UDim2.fromOffset(3, 14), UDim2.new(0, 3, 0.5, -7), COL.accent)
	bar.BackgroundTransparency = 1
	corner(bar, "full")
	gradient(bar, COL.accent, COL.accent2, 90)

	local page = Instance.new("ScrollingFrame")
	page.Size = UDim2.fromScale(1, 1)
	page.BackgroundTransparency = 1
	page.BorderSizePixel = 0
	page.ScrollBarThickness = 3
	page.ScrollBarImageColor3 = COL.accent
	page.CanvasSize = UDim2.new()
	page.AutomaticCanvasSize = Enum.AutomaticSize.None
	page.ScrollingDirection = Enum.ScrollingDirection.Y
	page.Visible = false
	page.Parent = content
	local ll = Instance.new("UIListLayout")
	ll.Padding = UDim.new(0, 6)
	ll.SortOrder = Enum.SortOrder.LayoutOrder
	ll.Parent = page
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 2)
	pad.PaddingBottom = UDim.new(0, 10)
	pad.Parent = page
	-- manual canvas: last row is never cut off
	local function fit()
		page.CanvasSize = UDim2.new(0, 0, 0, ll.AbsoluteContentSize.Y + 16)
	end
	track(ll:GetPropertyChangedSignal("AbsoluteContentSize"):Connect(fit))
	fit()

	pages[name] = page
	tabButtons[name] = { btn = b, bar = bar }
	track(b.MouseButton1Click:Connect(function() selectTab(name) end))
	track(b.MouseEnter:Connect(function()
		if not page.Visible then tween(b, 0.12, { BackgroundColor3 = COL.panel }) end
	end))
	track(b.MouseLeave:Connect(function()
		if not page.Visible then tween(b, 0.12, { BackgroundColor3 = COL.side }) end
	end))
	return page
end

-- controls ---------------------------------------------------------
local function rowFrame(page, h)
	local f = frame(page, UDim2.new(1, -8, 0, h or 30), UDim2.new(), COL.panel)
	f.LayoutOrder = nextOrder()
	corner(f, 7)
	stroke(f, COL.panel2, 1, 0.2)
	return f
end

local function addSection(page, str)
	local l = text(page, string.upper(str), UDim2.new(1, -8, 0, 16), UDim2.new(), Enum.Font.GothamBold, 10, COL.accent)
	l.LayoutOrder = nextOrder()
	l.TextTransparency = 0.1
end

local function hover(f)
	track(f.MouseEnter:Connect(function() tween(f, 0.12, { BackgroundColor3 = COL.panel2 }) end))
	track(f.MouseLeave:Connect(function() tween(f, 0.12, { BackgroundColor3 = COL.panel }) end))
end

local function addToggle(page, str, key, onChange)
	local f = rowFrame(page, 30)
	text(f, str, UDim2.new(1, -66, 1, 0), UDim2.fromOffset(10, 0), Enum.Font.GothamMedium, 12)
	local trackF = frame(f, UDim2.fromOffset(36, 18), UDim2.new(1, -46, 0.5, -9), COL.off)
	corner(trackF, "full")
	local ts = stroke(trackF, COL.accent, 2, 1)
	local knob = frame(trackF, UDim2.fromOffset(12, 12), UDim2.new(0, 3, 0.5, -6), COL.dim)
	corner(knob, "full")
	local click = Instance.new("TextButton")
	click.Size = UDim2.fromScale(1, 1)
	click.BackgroundTransparency = 1
	click.Text = ""
	click.ZIndex = 5
	click.Parent = f
	local function paint(instant)
		local on = CFG[key] and true or false
		apply(trackF, { BackgroundColor3 = on and COL.accent or COL.off }, instant)
		apply(knob, { Position = on and UDim2.new(1, -15, 0.5, -6) or UDim2.new(0, 3, 0.5, -6),
			BackgroundColor3 = on and Color3.new(1, 1, 1) or COL.dim }, instant)
		apply(ts, { Transparency = on and 0.45 or 1 }, instant)
	end
	paint(true)
	refreshers[#refreshers + 1] = function() paint(true) end
	hover(f)
	track(click.MouseButton1Click:Connect(function()
		CFG[key] = not CFG[key]
		paint(false)
		if onChange then onChange(CFG[key]) end
	end))
end

local function addSlider(page, str, key, minv, maxv, step, fmt)
	local f = rowFrame(page, 40)
	text(f, str, UDim2.new(0.62, 0, 0, 16), UDim2.fromOffset(10, 4), Enum.Font.GothamMedium, 12)
	local val = text(f, "", UDim2.new(0.38, -10, 0, 16), UDim2.new(0.62, 0, 0, 4), Enum.Font.GothamBold, 12, COL.accent2, Enum.TextXAlignment.Right)
	local hit = Instance.new("TextButton")
	hit.Size = UDim2.new(1, -20, 0, 14)
	hit.Position = UDim2.fromOffset(10, 22)
	hit.BackgroundTransparency = 1
	hit.Text = ""
	hit.Parent = f
	local bar = frame(hit, UDim2.new(1, 0, 0, 4), UDim2.new(0, 0, 0.5, -2), COL.off)
	corner(bar, "full")
	local fill = frame(bar, UDim2.new(0, 0, 1, 0), UDim2.new(), Color3.new(1, 1, 1))
	corner(fill, "full")
	gradient(fill, COL.accent, COL.accent2, 0)
	local knob = frame(bar, UDim2.fromOffset(12, 12), UDim2.new(0, 0, 0.5, -6), Color3.new(1, 1, 1))
	knob.AnchorPoint = Vector2.new(0.5, 0)
	corner(knob, "full")
	stroke(knob, COL.accent, 2, 0.35)
	local function paint()
		local a = math.clamp((CFG[key] - minv) / (maxv - minv), 0, 1)
		fill.Size = UDim2.new(a, 0, 1, 0)
		knob.Position = UDim2.new(a, 0, 0.5, -6)
		val.Text = string.format(fmt or "%.1f", CFG[key])
	end
	paint()
	refreshers[#refreshers + 1] = paint
	local dragging = false
	local function setFrom(x)
		local a = math.clamp((x - bar.AbsolutePosition.X) / math.max(bar.AbsoluteSize.X, 1), 0, 1)
		local v = minv + a * (maxv - minv)
		v = math.floor(v / step + 0.5) * step
		CFG[key] = math.clamp(v, minv, maxv)
		paint()
	end
	track(hit.InputBegan:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = true
			setFrom(i.Position.X)
		end
	end))
	track(UIS.InputChanged:Connect(function(i)
		if dragging and (i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch) then
			setFrom(i.Position.X)
		end
	end))
	track(UIS.InputEnded:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = false
		end
	end))
	hover(f)
end

local function styledBox(parent, size, pos, placeholder)
	local tb = Instance.new("TextBox")
	tb.Size = size
	tb.Position = pos
	tb.BackgroundColor3 = COL.bg
	tb.TextColor3 = COL.text
	tb.PlaceholderColor3 = COL.dim
	tb.PlaceholderText = placeholder or ""
	tb.Font = Enum.Font.Gotham
	tb.TextSize = 12
	tb.ClearTextOnFocus = false
	tb.TextXAlignment = Enum.TextXAlignment.Left
	tb.ClipsDescendants = true
	tb.Parent = parent
	corner(tb, 5)
	local s = stroke(tb, COL.panel2, 1, 0)
	track(tb.Focused:Connect(function() tween(s, 0.12, { Color = COL.accent }) end))
	track(tb.FocusLost:Connect(function() tween(s, 0.12, { Color = COL.panel2 }) end))
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 6)
	pad.Parent = tb
	return tb
end

local function addNumber(page, str, key, minv, maxv)
	local f = rowFrame(page, 30)
	text(f, str, UDim2.new(0.6, 0, 1, 0), UDim2.fromOffset(10, 0), Enum.Font.GothamMedium, 12)
	local tb = styledBox(f, UDim2.fromOffset(86, 20), UDim2.new(1, -96, 0.5, -10))
	local function paint() tb.Text = tostring(CFG[key]) end
	paint()
	refreshers[#refreshers + 1] = paint
	track(tb.FocusLost:Connect(function()
		local n = tonumber(tb.Text)
		if n then CFG[key] = math.clamp(n, minv, maxv) end
		paint()
	end))
	hover(f)
end

local function addText(page, str, key, placeholder)
	local f = rowFrame(page, 30)
	text(f, str, UDim2.new(0.3, 0, 1, 0), UDim2.fromOffset(10, 0), Enum.Font.GothamMedium, 12)
	local tb = styledBox(f, UDim2.new(0.7, -16, 0, 20), UDim2.new(0.3, 6, 0.5, -10), placeholder)
	local function paint() tb.Text = CFG[key] end
	paint()
	refreshers[#refreshers + 1] = paint
	track(tb.FocusLost:Connect(function() CFG[key] = tb.Text end))
end

local function addButton(page, str, fn, danger)
	local f = rowFrame(page, 30)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, -12, 0, 22)
	b.Position = UDim2.fromOffset(6, 4)
	b.BackgroundColor3 = Color3.new(1, 1, 1)
	b.Text = str
	b.TextColor3 = Color3.new(1, 1, 1)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 12
	b.AutoButtonColor = false
	b.Parent = f
	corner(b, 6)
	local g = gradient(b, danger and Color3.fromRGB(210, 70, 100) or COL.accent, danger and Color3.fromRGB(150, 40, 80) or COL.accent2, 0)
	track(b.MouseEnter:Connect(function() tween(g, 0.15, { Offset = Vector2.new(0.12, 0) }) end))
	track(b.MouseLeave:Connect(function() tween(g, 0.15, { Offset = Vector2.new(0, 0) }) end))
	track(b.MouseButton1Down:Connect(function() tween(b, 0.08, { Size = UDim2.new(1, -16, 0, 20) }) end))
	track(b.MouseButton1Up:Connect(function() tween(b, 0.08, { Size = UDim2.new(1, -12, 0, 22) }) end))
	track(b.MouseButton1Click:Connect(function() pcall(fn) end))
end

-- every builder is guarded: one bad property can never take the whole body down
local uiErrors = 0
local function guard(label, fn, fallback)
	return function(...)
		local ok, res = pcall(fn, ...)
		if ok then return res end
		uiErrors = uiErrors + 1
		warn("[DivineHub] ui " .. label .. " failed: " .. tostring(res))
		return fallback and fallback() or nil
	end
end
newTab = guard("newTab", newTab, function() return Instance.new("Frame") end)
selectTab = guard("selectTab", selectTab)
addSection = guard("section", addSection)
addToggle = guard("toggle", addToggle)
addSlider = guard("slider", addSlider)
addNumber = guard("number", addNumber)
addText = guard("text", addText)
addButton = guard("button", addButton)

-- MAIN ---------------------------------------------------------------
local pMain = newTab("MAIN")
addSection(pMain, "Farm")
addToggle(pMain, "Auto collect (own base)", "autoCollect")
addSlider(pMain, "Collect interval (s)", "collectInterval", 0.2, 10, 0.1, "%.1f")
addToggle(pMain, "Auto buy (conveyor)", "autoBuy")
addSlider(pMain, "Buy interval (s)", "buyInterval", 0.1, 5, 0.1, "%.1f")
addNumber(pMain, "Buy only if Earn >=", "buyMinEarn", 0, 1e15)
addSection(pMain, "Progression")
addToggle(pMain, "Auto rebirth", "autoRebirth")
addSlider(pMain, "Rebirth check (s)", "rebirthInterval", 1, 60, 1, "%.0f")
addToggle(pMain, "Auto daily reward", "autoDaily", function() dailyDone = false end)
addToggle(pMain, "Auto spin (args unverified)", "autoSpin")
addSlider(pMain, "Spin interval (s)", "spinInterval", 1, 60, 1, "%.0f")
addSection(pMain, "Shop")
addToggle(pMain, "Auto buy ingredient", "autoBuyIngredient")
addText(pMain, "Ingredient", "ingredientName", "name")
addSlider(pMain, "Ingredient interval (s)", "ingredientInterval", 0.2, 30, 0.1, "%.1f")

-- STEAL --------------------------------------------------------------
local pSteal = newTab("STEAL")
addSection(pSteal, "Bases")
addToggle(pSteal, "Auto steal (other bases)", "autoSteal")
addSlider(pSteal, "Steal interval (s)", "stealInterval", 0.1, 10, 0.1, "%.1f")
addNumber(pSteal, "Steal only if Earn >=", "stealMinEarn", 0, 1e15)
addSection(pSteal, "Prompts")
addToggle(pSteal, "Instant prompts", "instantPrompts")

-- PLAYER -------------------------------------------------------------
local pPlayer = newTab("PLAYER")
addSection(pPlayer, "Movement")
addToggle(pPlayer, "Apply speed / jump", "applySpeed")
addSlider(pPlayer, "WalkSpeed", "walkSpeed", 16, 200, 1, "%.0f")
addSlider(pPlayer, "JumpPower", "jumpPower", 50, 300, 1, "%.0f")
addToggle(pPlayer, "Infinite jump", "infJump")
addToggle(pPlayer, "Noclip", "noclip")
addSection(pPlayer, "Utility")
addToggle(pPlayer, "Anti-AFK", "antiAfk")

-- VISUAL -------------------------------------------------------------
local pVisual = newTab("VISUAL")
addSection(pVisual, "ESP")
addToggle(pVisual, "Brainrot ESP (conveyor)", "espBrainrot", function(on)
	if not on then clearEsp() end
end)

-- CODES --------------------------------------------------------------
local pCodes = newTab("CODES")
local redeemCounter = 0
local function parseCodes(s)
	local out = {}
	for c in string.gmatch(s, "[^%s,;]+") do out[#out + 1] = c end
	return out
end
addSection(pCodes, "Single code")
addText(pCodes, "Code", "redeemText", "type a code")
addButton(pCodes, "Redeem code", function()
	if CFG.redeemText == "" then notify("empty code") return end
	redeemCounter = redeemCounter + 1
	local ok = fire("Redeem", CFG.redeemText, redeemCounter)
	notify(ok and ("sent: " .. CFG.redeemText) or "RedeemCode remote missing")
end)
addSection(pCodes, "Batch (comma, space or newline)")
addText(pCodes, "List", "codeList", "CODE1, CODE2, CODE3")
addButton(pCodes, "Redeem all", function()
	local list = parseCodes(CFG.codeList)
	if #list == 0 then notify("list is empty") return end
	task.spawn(function()
		for i, c in ipairs(list) do
			if not running then break end
			redeemCounter = redeemCounter + 1
			fire("Redeem", c, redeemCounter)
			notify(string.format("code %d/%d: %s", i, #list, c))
			task.wait(1.3)
		end
	end)
end)

-- CONFIG -------------------------------------------------------------
local pConfig = newTab("CONFIG")
addSection(pConfig, "Profile")
addButton(pConfig, "Save config (JSON)", function()
	saveConfig()
	notify("config saved")
end)
addButton(pConfig, "Load config", function()
	loadConfig()
	for _, r in ipairs(refreshers) do pcall(r) end
	notify("config loaded")
end)
addSection(pConfig, "Hub")
local function unload()
	running = false
	clearEsp()
	for _, c in ipairs(conns) do pcall(function() c:Disconnect() end) end
	conns = {}
	if gui then gui:Destroy() end
	if getgenv then getgenv().DivineHubUnload = nil end
end
addButton(pConfig, "Unload hub", unload, true)
track(closeBtn.MouseButton1Click:Connect(unload))
if getgenv then getgenv().DivineHubUnload = unload end

selectTab("MAIN")
local tabCount = 0
for _ in pairs(pages) do tabCount = tabCount + 1 end

-- startup report: which remotes resolved on this build
local missing, total, found = {}, 0, 0
for key in pairs(REMOTES) do
	total = total + 1
	if getRemote(key) then found = found + 1 else missing[#missing + 1] = key end
end
footRight.Text = string.format("remotes %d/%d", found, total)
if uiErrors > 0 then
	footRight.Text = string.format("ui errors %d (see console)", uiErrors)
end
if found < total or uiErrors > 0 then footRight.TextColor3 = Color3.fromRGB(255, 190, 90) end
if #missing > 0 then
	warn("[DivineHub] remotes not found on this build, features gated: " .. table.concat(missing, ", "))
end
if not firetouchinterest then warn("[DivineHub] firetouchinterest missing: auto collect gated") end
if not fireproximityprompt then warn("[DivineHub] fireproximityprompt missing: auto steal gated") end
print(string.format("[DivineHub] loaded: %d tabs, %d ui errors. RightShift toggles the window.", tabCount, uiErrors))

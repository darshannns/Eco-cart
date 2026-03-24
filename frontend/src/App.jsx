import { useEffect, useState } from 'react'
import { BrowserProvider, Contract, formatUnits, parseUnits } from 'ethers'

const BASE = 'http://localhost:5000/api'

const defaultVendorProfile = {
  storeName: 'EcoCart Fresh',
  customerName: 'Walk-in Customer',
  upiId: 'ecocart@upi',
}

const ecoPointAbi = [
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function mint(uint256 amount)',
  'function mint(address to, uint256 amount)',
]

function buildUpiUri(receipt) {
  const params = new URLSearchParams({
    pa: receipt.vendorUpiId,
    pn: receipt.vendorName,
    tn: `Receipt ${receipt.id}`,
    am: receipt.total.toFixed(2),
    cu: 'INR',
  })

  return `upi://pay?${params.toString()}`
}

function createQrUrl(upiUri) {
  return `https://quickchart.io/qr?text=${encodeURIComponent(upiUri)}&size=260`
}

function createReceiptFromCart(cart, vendorProfile) {
  const subtotal = cart.reduce((sum, entry) => sum + entry.price * entry.quantity, 0)
  const carbonTotal = cart.reduce((sum, entry) => sum + entry.carbon * entry.quantity, 0)
  const ecoItems = cart.filter((entry) => entry.carbon <= 2.5).length
  const totalItems = cart.reduce((sum, entry) => sum + entry.quantity, 0)
  const ecoDiscount = ecoItems >= 2 ? Math.min(40, ecoItems * 5) : 0
  const total = Math.max(0, subtotal - ecoDiscount)

  const receipt = {
    id: `ECO-${Date.now().toString().slice(-6)}`,
    vendorName: vendorProfile.storeName,
    vendorUpiId: vendorProfile.upiId,
    customerName: vendorProfile.customerName,
    items: cart,
    subtotal,
    ecoDiscount,
    total,
    carbonTotal,
    totalItems,
  }

  receipt.upiUri = buildUpiUri(receipt)
  receipt.qrUrl = createQrUrl(receipt.upiUri)
  return receipt
}

function App() {
  const [authMode, setAuthMode] = useState('login')
  const [selectedRole, setSelectedRole] = useState('user')
  const [authName, setAuthName] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authUpiId, setAuthUpiId] = useState(defaultVendorProfile.upiId)
  const [status, setStatus] = useState('')
  const [currentAccount, setCurrentAccount] = useState(null)
  const [points, setPoints] = useState(0)
  const [vendorProfile, setVendorProfile] = useState(defaultVendorProfile)
  const [catalogItems, setCatalogItems] = useState([])
  const [catalogSearch, setCatalogSearch] = useState('')
  const [selectedItemId, setSelectedItemId] = useState('')
  const [unitPrice, setUnitPrice] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [cart, setCart] = useState([])
  const [generatedReceipt, setGeneratedReceipt] = useState(null)
  const [paymentDone, setPaymentDone] = useState(false)
  const [paymentStep, setPaymentStep] = useState(1)
  const [payMethod, setPayMethod] = useState('card')
  const [userTab, setUserTab] = useState('payment')
  const [claimableEcoPoints, setClaimableEcoPoints] = useState(0)
  const [walletAddress, setWalletAddress] = useState('')
  const [walletNetwork, setWalletNetwork] = useState('')
  const [tokenContractAddress, setTokenContractAddress] = useState('')
  const [tokenSymbol, setTokenSymbol] = useState('ECO')
  const [tokenDecimals, setTokenDecimals] = useState(18)
  const [walletTokenBalance, setWalletTokenBalance] = useState('0')
  const [transferTo, setTransferTo] = useState('')
  const [transferAmount, setTransferAmount] = useState('')
  const [reportLoading, setReportLoading] = useState(false)
  const [spendingReport, setSpendingReport] = useState(null)
  const [adviceResult, setAdviceResult] = useState({ source: '', tips: [] })
  const [cardForm, setCardForm] = useState({
    email: '',
    number: '',
    expiry: '',
    cvc: '',
    country: 'India',
    zip: '',
  })

  const filteredCatalog = catalogItems.filter((entry) =>
    entry.name.toLowerCase().includes(catalogSearch.trim().toLowerCase())
  )

  const selectedItem = filteredCatalog.find((entry) => entry.id === selectedItemId)
    || catalogItems.find((entry) => entry.id === selectedItemId)
    || filteredCatalog[0]
    || catalogItems[0]

  const authAccount = async () => {
    if (!authName.trim()) {
      setStatus('Enter a name to continue.')
      return
    }
    if (!authPassword.trim()) {
      setStatus('Enter a password to continue.')
      return
    }

    setStatus(authMode === 'login' ? 'Logging in...' : 'Registering...')

    try {
      const res = await fetch(`${BASE}/user/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: authMode,
          role: selectedRole,
          name: authName.trim(),
          password: authPassword,
          upi_id: selectedRole === 'vendor' ? authUpiId.trim() : '',
        }),
      })
      const data = await res.json()

      if (data.error) {
        setStatus(data.error)
        return
      }

      setCurrentAccount(data)
      setPoints(data.points || 0)
      setStatus('')

      if (data.role === 'vendor') {
        setVendorProfile((current) => ({
          ...current,
          storeName: data.name,
          upiId: data.upi_id || current.upiId,
        }))
      }
    } catch {
      setStatus('Unable to reach the backend.')
    }
  }

  const logout = () => {
    setCurrentAccount(null)
    setAuthName('')
    setAuthPassword('')
    setStatus('')
    setPaymentDone(false)
    setPaymentStep(1)
    setUserTab('payment')
    setClaimableEcoPoints(0)
  }

  const addItemToCart = () => {
    if (!selectedItem || quantity < 1) return
    const numericPrice = Number(unitPrice)
    if (!numericPrice || numericPrice <= 0) {
      setStatus('Enter a valid unit price before adding the item.')
      return
    }

    setCart((current) => {
      const existing = current.find((entry) => entry.id === selectedItem.id)
      if (existing) {
        return current.map((entry) =>
          entry.id === selectedItem.id
            ? { ...entry, quantity: entry.quantity + quantity, price: numericPrice }
            : entry
        )
      }

      return [
        ...current,
        {
          ...selectedItem,
          price: numericPrice,
          unit: '1 unit',
          quantity,
        },
      ]
    })
    setQuantity(1)
    setUnitPrice('')
    setStatus('')
  }

  const updateCartQuantity = (itemId, nextQuantity) => {
    if (nextQuantity <= 0) {
      setCart((current) => current.filter((entry) => entry.id !== itemId))
      return
    }

    setCart((current) =>
      current.map((entry) =>
        entry.id === itemId ? { ...entry, quantity: nextQuantity } : entry
      )
    )
  }

  const generateReceipt = () => {
    if (!cart.length) {
      setStatus('Add at least one item before generating a receipt.')
      return
    }
    if (!vendorProfile.storeName.trim() || !vendorProfile.upiId.trim()) {
      setStatus('Vendor name and UPI ID are required.')
      return
    }

    const receipt = createReceiptFromCart(cart, vendorProfile)
    setGeneratedReceipt(receipt)
    setPaymentDone(false)
    setPaymentStep(1)
    setStatus('Receipt ready. Ask the customer to scan the QR or open the UPI link.')
  }

  const completePayment = async () => {
    if (!currentAccount || currentAccount.role !== 'user' || !generatedReceipt) return

    const ecoPoints = Math.max(5, Math.round(20 - generatedReceipt.carbonTotal))
    setStatus('Confirming payment...')

    try {
      const res = await fetch(`${BASE}/user/${currentAccount.id}/points`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: ecoPoints }),
      })
      const data = await res.json()

      if (data.error) {
        setStatus(data.error)
        return
      }

      setPoints(data.points || 0)
      setClaimableEcoPoints((current) => current + ecoPoints)
      setPaymentDone(true)
      setPaymentStep(3)
      setStatus(`Payment marked as complete. ${ecoPoints} eco points added.`)

      await fetch(`${BASE}/shop/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: currentAccount.id,
          receipt_id: generatedReceipt.id,
          total: generatedReceipt.total,
          points_earned: ecoPoints,
          carbon_total: generatedReceipt.carbonTotal,
          items: generatedReceipt.items,
          vendor_name: generatedReceipt.vendorName,
        }),
      })
    } catch {
      setStatus('Payment update failed because the backend could not be reached.')
    }
  }

  const canPayNow = (
    cardForm.email.trim()
    && cardForm.number.trim()
    && cardForm.expiry.trim()
    && cardForm.cvc.trim()
  )

  const fetchSpendingReport = async () => {
    if (!currentAccount || currentAccount.role !== 'user') return
    setReportLoading(true)
    try {
      const reportRes = await fetch(`${BASE}/shop/user/${currentAccount.id}/report`)
      const reportData = await reportRes.json()
      setSpendingReport(reportData)

      const adviceRes = await fetch(`${BASE}/ai/spending-advice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: reportData }),
      })
      const adviceData = await adviceRes.json()
      setAdviceResult({
        source: adviceData.source || 'fallback',
        tips: adviceData.tips || [],
      })
    } catch {
      setStatus('Unable to load insights right now.')
    } finally {
      setReportLoading(false)
    }
  }

  const getWalletConnection = async () => {
    if (!window.ethereum) {
      setStatus('Install MetaMask to use Eco Wallet.')
      return null
    }

    const provider = new BrowserProvider(window.ethereum)
    await provider.send('eth_requestAccounts', [])
    const signer = await provider.getSigner()
    const address = await signer.getAddress()
    const network = await provider.getNetwork()

    setWalletAddress(address)
    setWalletNetwork(`${network.name} (${network.chainId.toString()})`)
    return { signer, address }
  }

  const connectWallet = async () => {
    try {
      await getWalletConnection()
      setStatus('')
    } catch {
      setStatus('Wallet connection failed.')
    }
  }

  const refreshWalletBalance = async () => {
    if (!tokenContractAddress.trim()) {
      setStatus('Enter token contract address first.')
      return
    }

    try {
      const connection = await getWalletConnection()
      if (!connection) return

      const contract = new Contract(tokenContractAddress.trim(), ecoPointAbi, connection.signer)
      const symbol = await contract.symbol().catch(() => 'ECO')
      const decimals = await contract.decimals().catch(() => 18)
      const rawBalance = await contract.balanceOf(connection.address)

      setTokenSymbol(symbol)
      setTokenDecimals(Number(decimals))
      setWalletTokenBalance(formatUnits(rawBalance, Number(decimals)))
      setStatus('Wallet balance updated.')
    } catch {
      setStatus('Unable to read token contract. Check contract address and network.')
    }
  }

  const mintClaimableEcoPoints = async () => {
    if (!tokenContractAddress.trim()) {
      setStatus('Enter token contract address first.')
      return
    }
    if (claimableEcoPoints <= 0) {
      setStatus('No claimable eco points yet. Complete a payment first.')
      return
    }

    try {
      const connection = await getWalletConnection()
      if (!connection) return

      const contract = new Contract(tokenContractAddress.trim(), ecoPointAbi, connection.signer)
      const amountUnits = parseUnits(String(claimableEcoPoints), tokenDecimals)

      let tx
      try {
        tx = await contract.mint(amountUnits)
      } catch {
        tx = await contract.mint(connection.address, amountUnits)
      }

      await tx.wait()
      setClaimableEcoPoints(0)
      await refreshWalletBalance()
      setStatus('Eco points minted as on-chain tokens.')
    } catch {
      setStatus('Mint failed. Ensure your contract supports mint and wallet is on correct network.')
    }
  }

  const transferEcoPoints = async () => {
    if (!tokenContractAddress.trim() || !transferTo.trim() || !transferAmount.trim()) {
      setStatus('Enter contract, recipient wallet, and amount.')
      return
    }

    try {
      const connection = await getWalletConnection()
      if (!connection) return

      const contract = new Contract(tokenContractAddress.trim(), ecoPointAbi, connection.signer)
      const amountUnits = parseUnits(transferAmount, tokenDecimals)
      const tx = await contract.transfer(transferTo.trim(), amountUnits)
      await tx.wait()
      setTransferAmount('')
      await refreshWalletBalance()
      setStatus('Eco token transfer completed.')
    } catch {
      setStatus('Transfer failed. Check recipient address, amount, and token contract.')
    }
  }

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const res = await fetch(`${BASE}/shop/catalog`)
        const data = await res.json()
        const items = data.items || []
        setCatalogItems(items)
        if (items.length > 0) {
          setSelectedItemId((current) => current || items[0].id)
        }
      } catch {
        setStatus('Unable to load catalog items right now.')
      }
    }

    fetchCatalog()
  }, [])

  useEffect(() => {
    if ((userTab === 'insights' || userTab === 'history') && currentAccount?.role === 'user') {
      fetchSpendingReport()
    }
  }, [userTab, currentAccount?.id, currentAccount?.role])

  const renderAuthScreen = () => (
    <div className="shell">
      <section className="hero">
        <div>
          <p className="eyebrow">Smart checkout for greener stores</p>
          <h1>EcoCart checkout starts with who you are.</h1>
          <p className="hero-copy">
            Vendors can build itemized receipts and share a scannable UPI QR. Users land directly on a payment-ready screen with rewards after checkout.
          </p>
        </div>
        <div className="hero-stats">
          <div className="stat-card">
            <span>Vendor mode</span>
            <strong>Create bill</strong>
            <p>Select products, generate a receipt, and show a Razorpay-style UPI QR experience.</p>
          </div>
          <div className="stat-card">
            <span>User mode</span>
            <strong>Pay instantly</strong>
            <p>Open a focused payment interface with receipt totals, UPI ID, and eco reward points.</p>
          </div>
        </div>
      </section>

      <section className="auth-card">
        <div className="toggle-row">
          <button className={authMode === 'login' ? 'toggle active' : 'toggle'} onClick={() => setAuthMode('login')}>Login</button>
          <button className={authMode === 'register' ? 'toggle active' : 'toggle'} onClick={() => setAuthMode('register')}>Register</button>
        </div>

        <div className="role-row">
          <button className={selectedRole === 'user' ? 'role active' : 'role'} onClick={() => setSelectedRole('user')}>User</button>
          <button className={selectedRole === 'vendor' ? 'role active' : 'role'} onClick={() => setSelectedRole('vendor')}>Vendor</button>
        </div>

        <label className="field">
          <span>Name</span>
          <input value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder={selectedRole === 'vendor' ? 'Store owner or store name' : 'Customer name'} />
        </label>

        <label className="field">
          <span>Password</span>
          <input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder={authMode === 'login' ? 'Enter password' : 'Create password'} />
        </label>

        {selectedRole === 'vendor' && (
          <label className="field">
            <span>UPI ID</span>
            <input value={authUpiId} onChange={(e) => setAuthUpiId(e.target.value)} placeholder="store@upi" />
          </label>
        )}

        <button className="primary" onClick={authAccount}>
          {authMode === 'login' ? `Continue as ${selectedRole}` : `Create ${selectedRole} account`}
        </button>

        {status && <p className="status">{status}</p>}
      </section>
    </div>
  )

  const renderVendorDashboard = () => (
    <div className="shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Vendor workspace</p>
          <h2>{currentAccount.name}</h2>
        </div>
        <button className="ghost" onClick={logout}>Logout</button>
      </section>

      <section className="dashboard-grid">
        <div className="panel">
          <h3>Create receipt</h3>
          <div className="form-grid">
            <label className="field">
              <span>Store name</span>
              <input value={vendorProfile.storeName} onChange={(e) => setVendorProfile((current) => ({ ...current, storeName: e.target.value }))} />
            </label>
            <label className="field">
              <span>Customer name</span>
              <input value={vendorProfile.customerName} onChange={(e) => setVendorProfile((current) => ({ ...current, customerName: e.target.value }))} />
            </label>
            <label className="field">
              <span>UPI ID</span>
              <input value={vendorProfile.upiId} onChange={(e) => setVendorProfile((current) => ({ ...current, upiId: e.target.value }))} />
            </label>
          </div>

          <div className="picker-row">
            <label className="field">
              <span>Search item</span>
              <input
                placeholder="Search all grocery items"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Item</span>
              <select value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)}>
                {filteredCatalog.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name} - {entry.category}
                  </option>
                ))}
              </select>
            </label>

            <label className="field small">
              <span>Unit price</span>
              <input
                type="number"
                min="1"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
            </label>

            <label className="field small">
              <span>Qty</span>
              <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(Number(e.target.value) || 1)} />
            </label>

            <button className="primary compact" onClick={addItemToCart}>Add item</button>
          </div>

          {selectedItem && (
            <div className="catalog-hint">
              <strong>{selectedItem.name}</strong>
              <span>Carbon {selectedItem.carbon} kg CO2e/kg</span>
              <span>Rating {selectedItem.rating}/10</span>
              <span>{selectedItem.category}</span>
              <span>{filteredCatalog.length} items matched</span>
            </div>
          )}

          <div className="receipt-list">
            {cart.length === 0 && <p className="empty">No items added yet.</p>}
            {cart.map((entry) => (
              <div className="line-item" key={entry.id}>
                <div>
                  <strong>{entry.name}</strong>
                  <p>{entry.unit}</p>
                </div>
                <div className="line-actions">
                  <button className="stepper" onClick={() => updateCartQuantity(entry.id, entry.quantity - 1)}>-</button>
                  <span>{entry.quantity}</span>
                  <button className="stepper" onClick={() => updateCartQuantity(entry.id, entry.quantity + 1)}>+</button>
                  <strong>Rs. {entry.price * entry.quantity}</strong>
                </div>
              </div>
            ))}
          </div>

          <button className="primary" onClick={generateReceipt}>Generate receipt</button>
        </div>

        <div className="panel receipt-preview">
          <h3>Receipt preview</h3>
          {!generatedReceipt && <p className="empty">Generate a receipt to show the payment QR and itemized bill.</p>}

          {generatedReceipt && (
            <>
              <div className="receipt-meta">
                <span>{generatedReceipt.id}</span>
                <span>{generatedReceipt.customerName}</span>
              </div>

              {generatedReceipt.items.map((entry) => (
                <div className="receipt-row" key={entry.id}>
                  <span>{entry.name} x {entry.quantity}</span>
                  <strong>Rs. {entry.price * entry.quantity}</strong>
                </div>
              ))}

              <div className="totals">
                <div className="receipt-row"><span>Subtotal</span><strong>Rs. {generatedReceipt.subtotal}</strong></div>
                <div className="receipt-row"><span>Eco discount</span><strong>- Rs. {generatedReceipt.ecoDiscount}</strong></div>
                <div className="receipt-row highlight"><span>Total</span><strong>Rs. {generatedReceipt.total.toFixed(2)}</strong></div>
              </div>

              <div className="razor-card">
                <div>
                  <p className="razor-tag">UPI collect</p>
                  <h4>Razorpay-style payment panel</h4>
                  <p>Customer can scan the QR below or tap the UPI deep link.</p>
                </div>
                <img className="qr-image" src={generatedReceipt.qrUrl} alt="UPI QR code for receipt payment" />
                <div className="upi-meta">
                  <span>{generatedReceipt.vendorUpiId}</span>
                  <a className="ghost linkish" href={generatedReceipt.upiUri}>Open UPI app</a>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {status && <p className="status inline-status">{status}</p>}
    </div>
  )

  const renderUserDashboard = () => (
    <div className="shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">User payment interface</p>
          <h2>{currentAccount.name}</h2>
        </div>
        <div className="topbar-actions">
          <span className="points-pill">{points} eco points</span>
          <button className="ghost" onClick={logout}>Logout</button>
        </div>
      </section>

      <section className="dashboard-grid user-view">
        <div className="tab-strip">
          <button className={userTab === 'payment' ? 'toggle active' : 'toggle'} onClick={() => setUserTab('payment')}>Payment</button>
          <button className={userTab === 'insights' ? 'toggle active' : 'toggle'} onClick={() => setUserTab('insights')}>Eco Insights</button>
          <button className={userTab === 'history' ? 'toggle active' : 'toggle'} onClick={() => setUserTab('history')}>Transaction History</button>
          <button className={userTab === 'wallet' ? 'toggle active' : 'toggle'} onClick={() => setUserTab('wallet')}>Eco Wallet</button>
        </div>

        {userTab === 'payment' && (
          <>
            <div className="panel">
              <h3>Payment summary</h3>
              {!generatedReceipt && (
                <p className="empty">
                  No vendor receipt is active in this session yet. Log in as a vendor, create a bill, then come back here to pay it.
                </p>
              )}

              {generatedReceipt && (
                <>
                  <div className="receipt-meta">
                    <span>{generatedReceipt.vendorName}</span>
                    <span>{generatedReceipt.id}</span>
                  </div>
                  {generatedReceipt.items.map((entry) => (
                    <div className="receipt-row" key={entry.id}>
                      <span>{entry.name} x {entry.quantity}</span>
                      <strong>Rs. {entry.price * entry.quantity}</strong>
                    </div>
                  ))}
                  <div className="totals">
                    <div className="receipt-row"><span>Subtotal</span><strong>Rs. {generatedReceipt.subtotal}</strong></div>
                    <div className="receipt-row"><span>Eco discount</span><strong>- Rs. {generatedReceipt.ecoDiscount}</strong></div>
                    <div className="receipt-row highlight"><span>Total to pay</span><strong>Rs. {generatedReceipt.total.toFixed(2)}</strong></div>
                  </div>
                </>
              )}
            </div>

            <div className="panel payment-panel">
              <h3>Payment flow</h3>
              {!generatedReceipt && <p className="empty">Waiting for a receipt from the vendor dashboard.</p>}

              {generatedReceipt && (
                <>
                  <div className="payment-flow">
                    <article className={paymentStep === 1 ? 'phone-card active' : 'phone-card'}>
                      <p className="amount">Rs. {generatedReceipt.total.toFixed(2)}</p>
                      <p className="muted-small">Goods and services</p>
                      <h4>Pay with</h4>
                      <div className="method-list">
                        <label className={payMethod === 'card' ? 'method active' : 'method'}>
                          <input type="radio" name="payMethod" checked={payMethod === 'card'} onChange={() => setPayMethod('card')} />
                          Card or debit card
                        </label>
                        <label className={payMethod === 'upi' ? 'method active' : 'method'}>
                          <input type="radio" name="payMethod" checked={payMethod === 'upi'} onChange={() => setPayMethod('upi')} />
                          Pay by bank app (UPI)
                        </label>
                        <div className="bank-pill">{generatedReceipt.vendorUpiId}</div>
                      </div>
                      <button className="flow-btn" onClick={() => setPaymentStep(2)}>Select</button>
                    </article>

                    <div className="flow-arrow">→</div>

                    <article className={paymentStep === 2 ? 'phone-card active' : 'phone-card'}>
                      <p className="amount">Rs. {generatedReceipt.total.toFixed(2)}</p>
                      <p className="muted-small">Goods and services</p>
                      <h4>{payMethod === 'card' ? 'Pay with card' : 'Pay with UPI'}</h4>

                      {payMethod === 'card' && (
                        <div className="card-fields">
                          <input placeholder="Email" value={cardForm.email} onChange={(e) => setCardForm((curr) => ({ ...curr, email: e.target.value }))} />
                          <input placeholder="Card number" value={cardForm.number} onChange={(e) => setCardForm((curr) => ({ ...curr, number: e.target.value }))} />
                          <div className="inline-inputs">
                            <input placeholder="MM/YY" value={cardForm.expiry} onChange={(e) => setCardForm((curr) => ({ ...curr, expiry: e.target.value }))} />
                            <input placeholder="CVC" value={cardForm.cvc} onChange={(e) => setCardForm((curr) => ({ ...curr, cvc: e.target.value }))} />
                          </div>
                          <div className="inline-inputs">
                            <input placeholder="Country" value={cardForm.country} onChange={(e) => setCardForm((curr) => ({ ...curr, country: e.target.value }))} />
                            <input placeholder="ZIP" value={cardForm.zip} onChange={(e) => setCardForm((curr) => ({ ...curr, zip: e.target.value }))} />
                          </div>
                        </div>
                      )}

                      {payMethod === 'upi' && (
                        <div className="upi-step">
                          <img className="qr-image mini" src={generatedReceipt.qrUrl} alt="UPI QR code for payment" />
                          <a className="ghost linkish upi-open" href={generatedReceipt.upiUri}>Open UPI app</a>
                        </div>
                      )}

                      <button className="flow-btn pay" onClick={completePayment} disabled={payMethod === 'card' && !canPayNow}>Pay</button>
                    </article>

                    <div className="flow-arrow">→</div>

                    <article className={paymentStep === 3 ? 'phone-card active' : 'phone-card'}>
                      <div className="success-icon">✓</div>
                      <h4>Payment successful!</h4>
                      <p className="muted-small">Receipt {generatedReceipt.id}</p>
                      <button className="flow-btn" onClick={() => setPaymentStep(1)}>Done</button>
                    </article>
                  </div>

                  <div className="flow-nav">
                    <button className="ghost" onClick={() => setPaymentStep((step) => Math.max(1, step - 1))} disabled={paymentStep === 1}>Back</button>
                    <div className="step-dots">
                      <span className={paymentStep === 1 ? 'dot active' : 'dot'} />
                      <span className={paymentStep === 2 ? 'dot active' : 'dot'} />
                      <span className={paymentStep === 3 ? 'dot active' : 'dot'} />
                    </div>
                    <button className="ghost" onClick={() => setPaymentStep((step) => Math.min(3, step + 1))} disabled={paymentStep === 3}>Next</button>
                  </div>

                  <div className="payment-note">
                    <p>Flow: Method selection to payment entry to success page. The payment points are added when you click Pay in step 2.</p>
                    <button className="primary" onClick={() => setPaymentStep(1)}>
                      Restart payment flow
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {userTab === 'insights' && (
          <>
            <div className="panel">
              <h3>Spending and rewards report</h3>
              {reportLoading && <p className="empty">Loading report...</p>}
              {!reportLoading && spendingReport && (
                <div className="insight-grid">
                  <div className="metric-card"><span>Total spent</span><strong>Rs. {spendingReport.total_spent || 0}</strong></div>
                  <div className="metric-card"><span>Points earned</span><strong>{spendingReport.total_points || 0}</strong></div>
                  <div className="metric-card"><span>Total orders</span><strong>{spendingReport.total_transactions || 0}</strong></div>
                  <div className="metric-card"><span>Avg order value</span><strong>Rs. {spendingReport.average_order_value || 0}</strong></div>
                </div>
              )}
            </div>

            <div className="panel">
              <h3>AI tips to save more and earn eco points</h3>
              {!reportLoading && adviceResult.tips.length === 0 && <p className="empty">No advice yet. Complete at least one payment.</p>}
              <div className="advice-list">
                {adviceResult.tips.map((tip, idx) => (
                  <div className="advice-item" key={`${idx}-${tip}`}>
                    <span>{idx + 1}</span>
                    <p>{tip}</p>
                  </div>
                ))}
              </div>
              {adviceResult.source && (
                <p className="muted-source">
                  Suggestions source: {adviceResult.source === 'groq' ? 'Groq AI' : 'Local fallback'}
                </p>
              )}
            </div>

          </>
        )}

        {userTab === 'history' && (
          <>
            <div className="panel wide-panel">
              <h3>Transaction history</h3>
              <p className="muted-source">All user payments are listed below with spend, points, and carbon impact.</p>
              {reportLoading && <p className="empty">Loading transactions...</p>}
              {!reportLoading && spendingReport?.orders?.length === 0 && <p className="empty">No transactions found yet.</p>}
              <div className="history-list">
                {(spendingReport?.orders || []).map((order) => (
                  <div className="history-row" key={`${order.id}-${order.receipt_id}`}>
                    <div>
                      <strong>{order.receipt_id}</strong>
                      <p>{order.vendor_name || 'EcoCart Vendor'}</p>
                    </div>
                    <div>
                      <span>Spent Rs. {order.total}</span>
                      <span>+{order.points_earned} points</span>
                      <span>Carbon {order.carbon_total} kg CO2e</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {userTab === 'wallet' && (
          <>
            <div className="panel">
              <h3>Eco wallet connection</h3>
              <div className="wallet-actions">
                <button className="primary" onClick={connectWallet}>Connect wallet</button>
                <button className="ghost" onClick={refreshWalletBalance}>Refresh balance</button>
              </div>
              <div className="wallet-grid">
                <div className="metric-card">
                  <span>Wallet address</span>
                  <strong>{walletAddress || 'Not connected'}</strong>
                </div>
                <div className="metric-card">
                  <span>Network</span>
                  <strong>{walletNetwork || 'Unknown'}</strong>
                </div>
                <div className="metric-card">
                  <span>On-chain balance</span>
                  <strong>{walletTokenBalance} {tokenSymbol}</strong>
                </div>
                <div className="metric-card">
                  <span>Claimable eco points</span>
                  <strong>{claimableEcoPoints}</strong>
                </div>
              </div>
            </div>

            <div className="panel">
              <h3>Tokenize and transfer eco points</h3>
              <label className="field">
                <span>Eco token contract address</span>
                <input
                  placeholder="0x..."
                  value={tokenContractAddress}
                  onChange={(e) => setTokenContractAddress(e.target.value)}
                />
              </label>
              <div className="wallet-actions">
                <button className="primary" onClick={mintClaimableEcoPoints}>Mint claimable points</button>
              </div>

              <div className="transfer-box">
                <label className="field">
                  <span>Recipient wallet</span>
                  <input
                    placeholder="0x recipient"
                    value={transferTo}
                    onChange={(e) => setTransferTo(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Amount ({tokenSymbol})</span>
                  <input
                    placeholder="10"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                  />
                </label>
                <button className="primary" onClick={transferEcoPoints}>Transfer eco tokens</button>
              </div>
              <p className="muted-source">
                MVP note: Use a token contract that supports ERC-20 transfer and mint. Mint tries `mint(amount)` then `mint(address, amount)`.
              </p>
            </div>
          </>
        )}
      </section>

      {status && <p className="status inline-status">{status}</p>}
    </div>
  )

  if (!currentAccount) {
    return renderAuthScreen()
  }

  return currentAccount.role === 'vendor'
    ? renderVendorDashboard()
    : renderUserDashboard()
}

export default App

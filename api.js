const API_SERVER = {
    ADMIN_TOKEN: 'leminhduc123', 
    DB_KEY: 'server_database_v2', // Đã đổi tên key để reset lại từ đầu
    
    // DỮ LIỆU MẪU ĐỂ TRANG CHỦ CÓ CÁI HIỂN THỊ
    INIT_DATA: [
        { 
            id: '1', 
            name: 'REGEDIT ', 
            desc: 'HỖ TRỢ THIẾT BỊ IOS', 
            downloads: 2492, 
            image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=400&auto=format&fit=crop', 
            fileUrl: 'https://drive.google.com/' 
        },
        { 
            id: '2', 
            name: 'HUD Full Đẹp', 
            desc: 'Giao diện HUD trong suốt, tâm rõ nét', 
            downloads: 1830, 
            image: 'https://images.unsplash.com/photo-1614850523459-c2f4c699c52e?q=80&w=400&auto=format&fit=crop', 
            fileUrl: 'https://drive.google.com/' 
        }
    ],

    _init() {
        if (!localStorage.getItem(this.DB_KEY)) {
            localStorage.setItem(this.DB_KEY, JSON.stringify(this.INIT_DATA));
        }
    },
    getAll() {
        this._init();
        return JSON.parse(localStorage.getItem(this.DB_KEY)) || [];
    },
    getById(id) {
        this._init();
        const data = JSON.parse(localStorage.getItem(this.DB_KEY)) || [];
        return data.find(item => item.id === id);
    },
    increaseDownload(id) {
        this._init();
        let data = this.getAll();
        const index = data.findIndex(item => item.id === id);
        if (index !== -1) {
            data[index].downloads += 1;
            localStorage.setItem(this.DB_KEY, JSON.stringify(data));
        }
    },
    addProduct(token, productData) {
        if (token !== this.ADMIN_TOKEN) throw new Error('Lỗi 401: Không có quyền Admin!');
        this._init();
        let data = this.getAll();
        data.unshift({ id: Date.now().toString(), ...productData, downloads: 0 });
        localStorage.setItem(this.DB_KEY, JSON.stringify(data));
    },
    updateProduct(token, id, productData) {
        if (token !== this.ADMIN_TOKEN) throw new Error('Lỗi 401: Không có quyền Admin!');
        this._init();
        let data = this.getAll();
        const index = data.findIndex(item => item.id === id);
        if (index !== -1) {
            data[index] = { ...data[index], ...productData };
            localStorage.setItem(this.DB_KEY, JSON.stringify(data));
        }
    },
    deleteProduct(token, id) {
        if (token !== this.ADMIN_TOKEN) throw new Error('Lỗi 401: Không có quyền Admin!');
        this._init();
        let data = this.getAll().filter(item => item.id !== id);
        localStorage.setItem(this.DB_KEY, JSON.stringify(data));
    }
};
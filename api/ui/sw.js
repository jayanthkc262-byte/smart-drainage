self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('Smart City Drainage bench',{body:event.data?.text()||'Review the private console.'})))
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/'))})

import { supabase } from '../supabaseClient.js';

const TABLE_NAME = 'usuario';

export class UsersService {
    static async getAllUsers() {
        const { data, error } = await supabase
            .from(TABLE_NAME)
            .select('id, primer_nombre, apellido_paterno, rol')
            .order('primer_nombre', { ascending: true });

        if (error) {
            console.error('Error fetching users:', error);
            return [];
        }

        return data.map(user => ({
            id: user.id,
            name: `${user.primer_nombre} ${user.apellido_paterno || ''} [${user.rol}]`,
            rol: user.rol
        }));
    }
}